import os
import re
import uuid
import base64
import sqlite3
import json
from datetime import datetime, date, timedelta
from functools import wraps
from flask import (
    Flask, render_template, request, redirect, url_for, flash,
    session, g, abort, jsonify, make_response, send_file, send_from_directory
)
import io
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from PIL import Image
import urllib.parse

from database import (
    get_db, init_db, seed_db, create_notification,
    get_unread_notifications_count, get_user_notifications,
    mark_notification_read, mark_all_notifications_read,
    toggle_favorite_farmer, is_farmer_favorited, get_buyer_favorites,
    save_quality_inspection, get_farmer_quality_inspections,
    log_ai_chat, update_order_lifecycle, get_order_timeline,
    create_payment_record, confirm_payment_record, confirm_cod_order,
    mark_payment_failed, ensure_listing_for_rescue_product,
    request_payment_refund, process_admin_refund, get_buyer_payments,
    get_farmer_payments, get_admin_payments, get_payment_by_order_id,
    get_available_stock, reserve_listing_stock, get_market_prices,
    get_crop_benchmark_price, save_chat_message, get_conversation_messages,
    get_user_chat_threads, get_weather_alerts,
    create_farmer_offer, get_farmer_offers, get_buyer_received_offers,
    get_offer_by_id, accept_farmer_offer, reject_farmer_offer,
    counter_farmer_offer, farmer_respond_counter_offer,
    update_order_harvest_and_quality, buyer_quality_decision,
    update_order_delivery_schedule, verify_order_handover,
    build_11_stage_timeline,
    create_rescue_product, get_shared_rescue_products, get_rescue_product_by_id,
    get_farmer_rescue_products, update_rescue_product, delete_rescue_product,
    create_direct_meeting, get_meeting_by_id, get_buyer_meetings,
    get_farmer_meetings, respond_direct_meeting, record_direct_inspection,
    record_direct_negotiation, confirm_direct_negotiation_agreement,
    initiate_or_update_direct_sale, confirm_direct_sale_step,
    get_direct_sale_by_id, get_direct_sales_for_user,
    get_direct_chat_messages, send_direct_chat_message,
    create_broadcast_announcement, get_active_broadcast_announcements,
    get_all_broadcast_announcements, toggle_broadcast_announcement_status,
    delete_broadcast_announcement, generate_user_email_verification_token,
    verify_user_email_by_token, admin_toggle_user_verification,
    get_recent_email_activity_logs,
    check_meeting_conflict, request_meeting_reschedule, respond_meeting_reschedule,
    get_reschedule_requests_for_user, get_meeting_reschedule_history,
    submit_seller_verification, get_seller_verification_by_farmer_id,
    get_all_seller_verifications, admin_review_seller_verification,
    get_verification_stats, create_seller_verification_otp,
    verify_seller_verification_otp, has_verified_seller_otp,
    submit_buyer_review, update_buyer_review, respond_seller_review, get_farmer_reviews, get_farmer_rating_summary,
    get_completed_transactions_for_review, get_buyer_reviews_submitted,
    get_all_buyer_reviews, delete_buyer_review,
    get_product_reviews, get_product_rating_summary, is_buyer_eligible_for_product_review,
    get_seller_product_reviews_dashboard, resolve_crop_photo
)
import email_service
from razorpay_gateway import (
    create_razorpay_order, verify_razorpay_signature,
    verify_webhook_signature, RAZORPAY_KEY_ID,
    get_razorpay_key_id, get_razorpay_key_secret,
    get_razorpay_webhook_secret, get_razorpay_mode,
    test_razorpay_connection, fetch_razorpay_payment,
    format_razorpay_method_label
)
import auth_service
from qr_generator import generate_qr_bytes
from translations import t, TRANSLATIONS
from ai_engine import (
    get_ai_rescue_advice, predict_freshness, recommend_smart_price,
    match_smart_buyers, grade_produce_quality, predict_market_demand,
    chat_with_farmfresh_ai, parse_voice_command, TN_DISTRICT_COORDINATES,
    calculate_haversine_distance, get_coordinates_for_location,
    resolve_nearest_tn_district
)

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'farmfresh-rescue-tamilnadu-secure-key-2026')

# Upload configuration
UPLOAD_FOLDER = os.path.join(app.root_path, 'static', 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp'}
MAX_FILE_SIZE = 3 * 1024 * 1024  # 3MB
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = MAX_FILE_SIZE

# Verification documents upload folder
VERIFICATIONS_UPLOAD_FOLDER = os.path.join(app.root_path, 'static', 'uploads', 'verifications')
os.makedirs(VERIFICATIONS_UPLOAD_FOLDER, exist_ok=True)
VERIFICATION_ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'pdf'}

def allowed_verification_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in VERIFICATION_ALLOWED_EXTENSIONS

def save_verification_file(file_obj):
    if not file_obj or not file_obj.filename:
        return None
    from werkzeug.utils import secure_filename
    original = secure_filename(file_obj.filename)
    if not allowed_verification_file(original):
        return None
    ext = original.rsplit('.', 1)[1].lower()
    unique_name = f"verify_{uuid.uuid4().hex[:12]}.{ext}"
    dest_path = os.path.join(VERIFICATIONS_UPLOAD_FOLDER, unique_name)
    file_obj.save(dest_path)
    return f"uploads/verifications/{unique_name}"

# Ensure database tables, seed data, and single authorized admin exist
try:
    init_db()
    seed_db()
    auth_service.seed_single_admin_account()
except Exception as _e:
    print(f"Database initialization notice: {_e}")

# Tamil Nadu Districts List for unified filtering and dropdowns
TN_DISTRICTS = [
    "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri",
    "Dindigul", "Erode", "Kallakurichi", "Kanchipuram", "Kanyakumari", "Karur",
    "Krishnagiri", "Madurai", "Mayiladuthurai", "Nagapattinam", "Namakkal", "Nilgiris",
    "Perambalur", "Pudukkottai", "Ramanathapuram", "Ranipet", "Salem", "Sivaganga",
    "Tenkasi", "Thanjavur", "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli",
    "Tirupathur", "Tiruppur", "Tiruvallur", "Tiruvannamalai", "Tiruvarur", "Vellore",
    "Viluppuram", "Virudhunagar"
]

CROP_CATEGORIES = [
    "Vegetables", "Fruits", "Grains & Pulses", "Spices & Herbs", "Flowers", "Plantation & Cash Crops"
]

CROP_UNITS = [
    "kg", "Quintal", "Tonne", "Crats (Approx 25kg)", "Bags (25kg)", "Bags (50kg)", "Pieces / Bunches"
]

BUYER_TYPES = [
    "Vegetable Shops", "Supermarkets", "Hotels and Restaurants",
    "Wholesalers", "Food Processing Companies", "Individual Consumers"
]

BUYER_TYPE_SYNONYMS = {
    "Vegetable Shops": ("vegetable", "veg shop", "mandi", "vendor", "stall"),
    "Supermarkets": ("supermarket", "mart", "grocery", "hypermarket", "retail", "store"),
    "Hotels and Restaurants": ("hotel", "restaurant", "catering", "resort", "dhaba", "cafe", "kitchen"),
    "Wholesalers": ("wholesale", "wholesaler", "trader", "distributor", "broker", "bulk"),
    "Food Processing Companies": ("processing", "processor", "factory", "mill", "food", "export", "packaging"),
    "Individual Consumers": ("individual", "consumer", "home", "household", "family", "personal"),
}


def normalize_buyer_type(raw_val):
    """Map raw buyer business_type/user_type strings to one of the canonical BUYER_TYPES."""
    val = str(raw_val or "").strip()
    if not val:
        return ""
    low = val.lower()
    for canonical in BUYER_TYPES:
        if low == canonical.lower():
            return canonical
    for canonical, keywords in BUYER_TYPE_SYNONYMS.items():
        if any(k in low for k in keywords):
            return canonical
    return val


def match_buyer_type(raw_val, selected_filter):
    """Return True if raw_val belongs to the selected_filter buyer business type."""
    if not selected_filter or selected_filter.strip().lower() in ("", "all", "all buyer types"):
        return True
    sel_canon = normalize_buyer_type(selected_filter)
    val_canon = normalize_buyer_type(raw_val)
    if val_canon.lower() == sel_canon.lower():
        return True
    return selected_filter.strip().lower() in str(raw_val or "").lower()


def _parse_range_pair(min_str, max_str):
    """Parse optional numeric min/max filter strings and auto-swap if min > max."""
    lo, hi = None, None
    if min_str not in (None, ""):
        try:
            lo = float(min_str)
        except (ValueError, TypeError):
            lo = None
    if max_str not in (None, ""):
        try:
            hi = float(max_str)
        except (ValueError, TypeError):
            hi = None
    if lo is not None and hi is not None and lo > hi:
        lo, hi = hi, lo
    return lo, hi


def _district_matches(record_district, selected_district):
    """Case-insensitive district match with Trichy/Tiruchirappalli alias support."""
    if not selected_district or selected_district.strip().lower() in ("", "all"):
        return True
    sel = selected_district.strip().lower()
    rec = str(record_district or "").strip().lower()
    if sel in ("trichy", "tiruchirappalli") and rec in ("trichy", "tiruchirappalli"):
        return True
    return sel == rec or sel in rec

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def validate_and_save_image(file_storage):
    """Safely validate, resize, and save an uploaded image file."""
    if not file_storage or file_storage.filename == '':
        return None
    
    if not allowed_file(file_storage.filename):
        return None

    try:
        ext = file_storage.filename.rsplit('.', 1)[1].lower()
        unique_name = f"produce_{int(datetime.now().timestamp())}_{secure_filename(file_storage.filename)}"
        target_path = os.path.join(app.config['UPLOAD_FOLDER'], unique_name)

        img = Image.open(file_storage)
        img.verify()

        file_storage.seek(0)
        img = Image.open(file_storage)

        if img.mode in ("RGBA", "P"):
            img = img.convert("RGB")

        max_dim = 1200
        if img.width > max_dim or img.height > max_dim:
            img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

        img.save(target_path, optimize=True, quality=85)
        return unique_name
    except Exception as e:
        app.logger.error(f"Image upload validation error: {e}")
        return None


def save_base64_image(data_uri, folder=None, prefix='mobile'):
    """Decode and validate a base64 image string from mobile clients."""
    if not data_uri or not isinstance(data_uri, str):
        return None
    try:
        raw = data_uri.strip()
        if ',' in raw and raw.startswith('data:'):
            raw = raw.split(',', 1)[1]
        raw_bytes = base64.b64decode(raw, validate=False)
        if not raw_bytes or len(raw_bytes) > MAX_FILE_SIZE:
            return None
        img = Image.open(io.BytesIO(raw_bytes))
        img.verify()
        img = Image.open(io.BytesIO(raw_bytes))
        if img.mode in ("RGBA", "P", "LA"):
            img = img.convert("RGB")
        max_dim = 1200
        if img.width > max_dim or img.height > max_dim:
            img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        dest_dir = folder or app.config['UPLOAD_FOLDER']
        os.makedirs(dest_dir, exist_ok=True)
        unique_name = f"{prefix}_{int(datetime.now().timestamp())}_{uuid.uuid4().hex[:8]}.jpg"
        target_path = os.path.join(dest_dir, unique_name)
        img.save(target_path, format='JPEG', optimize=True, quality=85)
        return unique_name
    except Exception as e:
        app.logger.error(f"Base64 image save error: {e}")
        return None

# ==========================================
# Helpers & Context Processors
# ==========================================

def get_current_user():
    """
    Retrieve current logged-in user from:
    1. Explicit Authorization header ('Bearer <jwt>') — takes priority for mobile/API clients
    2. Flask session
    3. Signed JWT cookie ('farmfresh_auth_token')
    """
    user = None

    # 1. Explicit Authorization: Bearer <jwt> header takes priority (mobile / stateless API)
    auth_header = (request.headers.get('Authorization') or '').strip()
    if auth_header.startswith('Bearer '):
        bearer_token = auth_header.split(' ', 1)[1].strip()
        if bearer_token:
            payload = auth_service.decode_jwt_token(bearer_token)
            if payload and 'user_id' in payload:
                user = auth_service.get_user_by_id(payload['user_id'])
                if user and user.get('is_active') == 1:
                    return user
                return None

    # 2. Check Flask session
    user_id = session.get('user_id')
    if user_id:
        user = auth_service.get_user_by_id(user_id)

    # 3. Check JWT token in cookie
    if not user:
        jwt_token = request.cookies.get('farmfresh_auth_token')
        if jwt_token:
            payload = auth_service.decode_jwt_token(jwt_token)
            if payload and 'user_id' in payload:
                user = auth_service.get_user_by_id(payload['user_id'])
                if user and user.get('is_active') == 1:
                    session['user_id'] = user['id']
                    session['user_name'] = user['name']
                    session['user_role'] = user['role']

    # 4. Check active status
    if user and user.get('is_active') == 0:
        session.clear()
        return None

    return user

@app.before_request
def load_request_state():
    # Handle CORS preflight cleanly for React Native / Expo mobile & web clients
    if request.method == 'OPTIONS' and request.path.startswith('/api/'):
        resp = make_response('', 204)
        resp.headers['Access-Control-Allow-Origin'] = request.headers.get('Origin', '*')
        resp.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
        resp.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With'
        resp.headers['Access-Control-Allow-Credentials'] = 'true'
        return resp

    # Language resolution: session -> cookie -> default 'en'
    if 'lang' not in session:
        session['lang'] = request.cookies.get('farmfresh_lang', 'en')
    if session['lang'] not in ['en', 'ta']:
        session['lang'] = 'en'
    g.lang = session['lang']
    g.user = get_current_user()

@app.after_request
def add_mobile_cors_headers(response):
    if request.path.startswith('/api/'):
        response.headers['Access-Control-Allow-Origin'] = request.headers.get('Origin', '*')
        response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With'
        response.headers['Access-Control-Allow-Credentials'] = 'true'
    return response

def calculate_listing_age(created_at_val):
    """Calculate days since listing was posted."""
    if not created_at_val:
        return 0, "Today"
    try:
        if isinstance(created_at_val, str):
            if ' ' in created_at_val:
                dt = datetime.strptime(created_at_val.split('.')[0], '%Y-%m-%d %H:%M:%S')
            else:
                dt = datetime.strptime(created_at_val, '%Y-%m-%d')
        else:
            dt = created_at_val

        diff_days = (datetime.now() - dt).days
        if diff_days <= 0:
            return 0, "Today"
        elif diff_days == 1:
            return 1, "1 day ago"
        else:
            return diff_days, f"{diff_days} days ago"
    except Exception:
        return 0, "Recently"

def get_listing_urgency_info(listing):
    """
    Computes transparent urgency classification based on:
    - Listing status (Available / Sold)
    - Stored urgency level
    - Harvest date & shelf life
    - Estimated freshness date (if provided)
    - Days since posted
    """
    if listing['status'] != 'Available':
        return {
            'level': 'Sold Out',
            'badge_class': 'badge-sold',
            'is_urgent': False,
            'reason': 'Sold'
        }

    # If explicit urgency set
    stored_urgency = listing.get('urgency_level') if isinstance(listing, dict) else listing['urgency_level']
    if stored_urgency == 'Urgent Sale':
        return {
            'level': 'Urgent Sale',
            'badge_class': 'badge-urgent-sale',
            'is_urgent': True,
            'reason': 'Immediate clearance requested by farmer'
        }

    # Check estimated freshness date
    freshness_date = listing.get('estimated_freshness_date') if isinstance(listing, dict) else listing['estimated_freshness_date']
    if freshness_date:
        try:
            f_dt = datetime.strptime(str(freshness_date).split()[0], '%Y-%m-%d').date()
            days_left = (f_dt - date.today()).days
            if days_left <= 1:
                return {
                    'level': 'Urgent Sale',
                    'badge_class': 'badge-urgent-sale',
                    'is_urgent': True,
                    'reason': 'Estimated freshness window ending in <= 24 hrs'
                }
            elif days_left <= 3:
                return {
                    'level': 'Needs Attention',
                    'badge_class': 'badge-needs-attention',
                    'is_urgent': True,
                    'reason': f'Estimated freshness window ends in {days_left} days'
                }
        except Exception:
            pass

    # Check listing age (>= 3 days unsold)
    days_old, _ = calculate_listing_age(listing['created_at'])
    if days_old >= 4:
        return {
            'level': 'Urgent Sale',
            'badge_class': 'badge-urgent-sale',
            'is_urgent': True,
            'reason': f'Unsold for {days_old} days. Swift clearance recommended'
        }
    elif days_old >= 3:
        return {
            'level': 'Needs Attention',
            'badge_class': 'badge-needs-attention',
            'is_urgent': True,
            'reason': f'Unsold for {days_old} days'
        }

    # Check days since harvest
    try:
        h_date = datetime.strptime(str(listing['harvest_date']).split()[0], '%Y-%m-%d').date()
        days_harvest = (date.today() - h_date).days
        category = listing['category']
        if category in ['Vegetables', 'Flowers'] and days_harvest >= 4:
            return {
                'level': 'Needs Attention',
                'badge_class': 'badge-needs-attention',
                'is_urgent': True,
                'reason': f'Harvested {days_harvest} days ago'
            }
    except Exception:
        pass

    return {
        'level': 'Available',
        'badge_class': 'badge-available',
        'is_urgent': False,
        'reason': 'Fresh harvest'
    }

def is_needs_attention(listing):
    info = get_listing_urgency_info(listing)
    return info['is_urgent']

def log_activity(action, details, email=None):
    """Log platform actions for admin oversight."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO activity_logs (action, details, user_email) VALUES (?, ?, ?)",
            (action, details, email or (g.user['email'] if g.user else 'System'))
        )
        conn.commit()
        conn.close()
    except Exception as e:
        app.logger.error(f"Error logging activity: {e}")

@app.context_processor
def inject_global_template_vars():
    """Inject globally useful values and helper functions into all templates."""
    current_lang = session.get('lang', 'en')
    unread_count = 0
    if g.user:
        unread_count = get_unread_notifications_count(g.user['id'])

    return {
        'current_user': g.user,
        'lang': current_lang,
        't': lambda k: t(k, current_lang),
        '_t': lambda k: t(k, current_lang),
        'unread_count': unread_count,
        'calculate_listing_age': calculate_listing_age,
        'get_listing_urgency_info': get_listing_urgency_info,
        'is_needs_attention': is_needs_attention,
        'resolve_crop_photo': resolve_crop_photo,
        'predict_freshness': predict_freshness,
        'recommend_smart_price': recommend_smart_price,
        'is_farmer_favorited': lambda f_id: is_farmer_favorited(g.user['id'], f_id) if g.user and g.user['role'] == 'buyer' else False,
        'tn_districts': TN_DISTRICTS,
        'crop_categories': CROP_CATEGORIES,
        'crop_units': CROP_UNITS,
        'buyer_types': BUYER_TYPES,
        'tn_district_coordinates': TN_DISTRICT_COORDINATES,
        'translations_json': json.dumps(TRANSLATIONS.get(current_lang, TRANSLATIONS['en'])),
        'now_year': datetime.now().year
    }

# ==========================================
# Decorators for Authentication & Roles
# ==========================================

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not g.user:
            if request.is_json or request.path.startswith('/api/'):
                return jsonify({'error': 'Authentication required. Please log in.', 'code': 'UNAUTHENTICATED'}), 401
            flash("Please log in to continue.", "warning")
            return redirect(url_for('login', next=request.url))
        return f(*args, **kwargs)
    return decorated_function

def role_required(allowed_roles):
    if isinstance(allowed_roles, str):
        allowed_roles = [allowed_roles]
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if not g.user:
                if request.is_json or request.path.startswith('/api/'):
                    return jsonify({'error': 'Authentication required. Please log in.', 'code': 'UNAUTHENTICATED'}), 401
                flash("Please log in to continue.", "warning")
                return redirect(url_for('login', next=request.url))
            if g.user['role'] not in allowed_roles:
                if request.is_json or request.path.startswith('/api/'):
                    return jsonify({'error': 'Access denied. Unauthorized role.', 'code': 'FORBIDDEN'}), 403
                flash("Access denied. You do not have permissions for this page.", "danger")
                if g.user['role'] == 'farmer':
                    return redirect(url_for('farmer_dashboard'))
                elif g.user['role'] == 'buyer':
                    return redirect(url_for('buyer_dashboard'))
                elif g.user['role'] == 'admin':
                    return redirect(url_for('admin_dashboard'))
                return redirect(url_for('login'))
            return f(*args, **kwargs)
        return decorated_function
    return decorator

def farmer_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not g.user:
            if request.is_json or request.path.startswith('/api/'):
                return jsonify({'error': 'Authentication required. Please log in as a Farmer.', 'code': 'UNAUTHENTICATED'}), 401
            flash("Please log in as a Farmer to access the Farmer Portal.", "warning")
            return redirect(url_for('login_farmer', next=request.url))
        if g.user['role'] != 'farmer':
            if request.is_json or request.path.startswith('/api/'):
                return jsonify({'error': 'Forbidden. Only registered farmers may access this portal.', 'code': 'FORBIDDEN'}), 403
            flash("Access denied. The Farmer Portal is reserved for registered farmers.", "danger")
            if g.user['role'] == 'buyer':
                return redirect(url_for('buyer_dashboard'))
            elif g.user['role'] == 'admin':
                return redirect(url_for('admin_dashboard'))
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated_function

def buyer_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not g.user:
            if request.is_json or request.path.startswith('/api/'):
                return jsonify({'error': 'Authentication required. Please log in as a Buyer.', 'code': 'UNAUTHENTICATED'}), 401
            flash("Please log in as a Buyer to access the Buyer Portal.", "warning")
            return redirect(url_for('login_buyer', next=request.url))
        if g.user['role'] != 'buyer':
            if request.is_json or request.path.startswith('/api/'):
                return jsonify({'error': 'Forbidden. Only registered buyers may access this portal.', 'code': 'FORBIDDEN'}), 403
            flash("Access denied. The Buyer Portal is reserved for registered buyers.", "danger")
            if g.user['role'] == 'farmer':
                return redirect(url_for('farmer_dashboard'))
            elif g.user['role'] == 'admin':
                return redirect(url_for('admin_dashboard'))
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated_function

def admin_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not g.user:
            if request.is_json or request.path.startswith('/api/'):
                return jsonify({'error': 'Authentication required. Administrator login required.', 'code': 'UNAUTHENTICATED'}), 401
            flash("Administrator login required to access the Admin Panel.", "warning")
            return redirect(url_for('login_admin', next=request.url))
        if g.user['role'] != 'admin':
            if request.is_json or request.path.startswith('/api/'):
                return jsonify({'error': 'Forbidden. Administrator privileges required.', 'code': 'FORBIDDEN'}), 403
            flash("Access denied. Administrator privileges required.", "danger")
            if g.user['role'] == 'farmer':
                return redirect(url_for('farmer_dashboard'))
            elif g.user['role'] == 'buyer':
                return redirect(url_for('buyer_dashboard'))
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated_function

# ==========================================
# Language Switcher Route
# ==========================================

@app.route('/set-language/<lang_code>')
def set_language(lang_code):
    if lang_code in ['en', 'ta']:
        session['lang'] = lang_code
    next_url = request.referrer or url_for('index')
    # Prevent open redirect loops
    if '/set-language/' in next_url:
        next_url = url_for('index')
    resp = make_response(redirect(next_url))
    resp.set_cookie('farmfresh_lang', session['lang'], max_age=60*60*24*365)
    return resp

# ==========================================
# Public Routes
# ==========================================

@app.route('/')
def index():
    """
    Entry point:
    When users open the website, display the Login / Welcome page first.
    If already authenticated, immediately direct them to their role-specific dashboard.
    """
    if g.user:
        if g.user['role'] == 'farmer':
            return redirect(url_for('farmer_dashboard'))
        elif g.user['role'] == 'buyer':
            return redirect(url_for('buyer_dashboard'))
        elif g.user['role'] == 'admin':
            return redirect(url_for('admin_dashboard'))
    return redirect(url_for('login'))

@app.route('/home')
@app.route('/marketplace')
def marketplace_home():
    if not g.user:
        return redirect(url_for('login'))
    conn = get_db()
    cursor = conn.cursor()

    # Statistics for impact counters
    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available'")
    available_count = cursor.fetchone()[0]

    # Needs attention count (Available and >= 3 days old or urgent)
    cursor.execute("""
        SELECT COUNT(*) FROM listings 
        WHERE status = 'Available' 
        AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale')
    """)
    needs_attention_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM users WHERE is_active = 1")
    total_users_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Sold'")
    rescued_sold_count = cursor.fetchone()[0]

    # Total quantity sold/rescued in kg
    cursor.execute("SELECT COALESCE(SUM(quantity), 0) FROM listings WHERE status = 'Sold'")
    total_qty_rescued = cursor.fetchone()[0]

    # High-priority Urgent / Needs Attention produce (real-image showcase)
    cursor.execute("""
        SELECT * FROM listings 
        WHERE status = 'Available' 
        AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale')
        ORDER BY (CASE WHEN urgency_level = 'Urgent Sale' THEN 0 ELSE 1 END),
                 (CASE WHEN photo IS NOT NULL AND photo != '' THEN 0 ELSE 1 END),
                 id ASC
        LIMIT 9
    """)
    urgent_listings = cursor.fetchall()

    # Fresh listings (latest harvests)
    cursor.execute("""
        SELECT * FROM listings 
        WHERE status = 'Available' 
        ORDER BY created_at DESC 
        LIMIT 6
    """)
    recent_listings = cursor.fetchall()

    conn.close()

    return render_template(
        'index.html',
        available_count=available_count,
        needs_attention_count=needs_attention_count,
        total_users_count=total_users_count,
        rescued_sold_count=rescued_sold_count,
        total_qty_rescued=total_qty_rescued,
        urgent_listings=urgent_listings,
        recent_listings=recent_listings
    )

@app.route('/about')
def about():
    return render_template('about.html')

@app.route('/listings')
def browse_listings():
    conn = get_db()
    cursor = conn.cursor()

    # Query parameters
    search_q = request.args.get('q', '').strip()
    category = request.args.get('category', '').strip()
    district = request.args.get('district', '').strip()
    village = request.args.get('village', '').strip()
    min_price = request.args.get('min_price', '').strip()
    max_price = request.args.get('max_price', '').strip()
    min_qty = request.args.get('min_qty', '').strip()
    max_qty = request.args.get('max_qty', '').strip()
    urgency = request.args.get('urgency', '').strip()  # 'urgent_only'
    status_filter = request.args.get('status', 'Available').strip()
    sort_by = request.args.get('sort', 'urgent').strip()
    radius_km_str = request.args.get('radius_km', '').strip()
    lat_str = request.args.get('lat', '').strip()
    lng_str = request.args.get('lng', '').strip()
    try:
        radius_km = float(radius_km_str) if radius_km_str else 0.0
    except (ValueError, TypeError):
        radius_km = 0.0
    try:
        lat_param = float(lat_str) if lat_str else None
        lng_param = float(lng_str) if lng_str else None
    except (ValueError, TypeError):
        lat_param, lng_param = None, None
    has_gps = (lat_param is not None and lng_param is not None)

    min_p_val, max_p_val = _parse_range_pair(min_price, max_price)
    min_q_val, max_q_val = _parse_range_pair(min_qty, max_qty)

    # Base query
    query = "SELECT * FROM listings WHERE 1=1"
    params = []

    # Status filter
    if status_filter and status_filter != 'All':
        query += " AND status = ?"
        params.append(status_filter)

    # Keyword search across crop_name, village_town, district, farmer_name, description
    if search_q:
        query += """ AND (
            crop_name LIKE ? OR 
            village_town LIKE ? OR 
            district LIKE ? OR 
            pin_code LIKE ? OR 
            farmer_name LIKE ? OR 
            description LIKE ?
        )"""
        search_param = f"%{search_q}%"
        params.extend([search_param] * 6)

    # Category filter (case-insensitive)
    if category:
        query += " AND LOWER(category) = LOWER(?)"
        params.append(category)

    # District filter: when radius_km > 0 or GPS is active, use Haversine radius instead of exact-only district match!
    if district and radius_km <= 0 and not has_gps:
        _, _, canon_dist = get_coordinates_for_location('', district)
        d_low = district.lower()
        c_low = canon_dist.lower()
        alias_pats = {f"%{d_low}%", f"%{c_low}%"}
        if c_low == 'tiruppur':
            alias_pats.add('%tirupur%')
        elif c_low == 'viluppuram':
            alias_pats.add('%villupuram%')
        elif c_low == 'tiruchirappalli':
            alias_pats.add('%trichy%')
        or_clauses = " OR ".join(["LOWER(district) LIKE ? OR LOWER(village_town) LIKE ?" for _ in alias_pats])
        query += f" AND ({or_clauses})"
        for pat in alias_pats:
            params.extend([pat, pat])

    # Village filter
    if village:
        query += " AND village_town LIKE ?"
        params.append(f"%{village}%")

    # Price filters
    if min_p_val is not None:
        query += " AND price_per_unit >= ?"
        params.append(min_p_val)

    if max_p_val is not None:
        query += " AND price_per_unit <= ?"
        params.append(max_p_val)

    # Quantity filters
    if min_q_val is not None:
        query += " AND quantity >= ?"
        params.append(min_q_val)

    if max_q_val is not None:
        query += " AND quantity <= ?"
        params.append(max_q_val)

    # Urgency filter: listings unsold >= 3 days or marked urgent
    if urgency == 'urgent_only':
        query += " AND status = 'Available' AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale')"

    # Sorting
    if sort_by == 'price_low':
        query += " ORDER BY price_per_unit ASC"
    elif sort_by == 'price_high':
        query += " ORDER BY price_per_unit DESC"
    elif sort_by == 'newest':
        query += " ORDER BY created_at DESC"
    elif sort_by == 'harvest_recent':
        query += " ORDER BY harvest_date DESC"
    elif sort_by == 'urgent':
        # Prioritize Urgent Sale and 3+ days old listings first to prevent waste, then newest
        query += """ ORDER BY 
            (CASE 
                WHEN status = 'Available' AND urgency_level = 'Urgent Sale' THEN 0 
                WHEN status = 'Available' AND (julianday('now') - julianday(created_at)) >= 3 THEN 1 
                ELSE 2 
            END), created_at ASC"""
    else:
        query += " ORDER BY created_at DESC"

    cursor.execute(query, params)
    raw_listings = [dict(r) for r in cursor.fetchall()]

    # Compute real Haversine distance from Live GPS, selected district, or logged-in user's district
    if has_gps:
        nearest_d, _, _ = resolve_nearest_tn_district(lat_param, lng_param)
        c_lat, c_lng = lat_param, lng_param
        nearby_center_name = f"GPS • {nearest_d}"
    else:
        center_dist_input = district or (g.user.get('district') if g.user else '') or 'Coimbatore'
        c_lat, c_lng, nearby_center_name = get_coordinates_for_location('', center_dist_input)
    listings = []
    for item in raw_listings:
        p_lat, p_lng, _ = get_coordinates_for_location(item.get('village_town') or '', item.get('district') or '')
        dist_info = calculate_haversine_distance(c_lat, c_lng, p_lat, p_lng)
        dkm = float(dist_info.get('distance_km', 0))
        item['distance_km'] = dkm
        item['transit_text'] = dist_info.get('transit_text', 'Same locality')
        if radius_km > 0 and dkm > radius_km:
            continue
        listings.append(item)

    if sort_by == 'nearest' or radius_km > 0 or has_gps:
        listings.sort(key=lambda x: (x.get('distance_km', 9999), 0 if x.get('urgency_level') == 'Urgent Sale' else 1))

    # Dedicated Rescue section listings (urgent / needs attention)
    cursor.execute("""
        SELECT * FROM listings 
        WHERE status = 'Available' 
        AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale')
        ORDER BY (CASE WHEN urgency_level = 'Urgent Sale' THEN 0 ELSE 1 END), created_at ASC
        LIMIT 4
    """)
    urgent_spotlight = cursor.fetchall()

    # Pre-calculate counts for quick tabs
    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available'")
    total_available = cursor.fetchone()[0]

    cursor.execute("""
        SELECT COUNT(*) FROM listings 
        WHERE status = 'Available' 
        AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale')
    """)
    total_urgent = cursor.fetchone()[0]

    conn.close()

    return render_template(
        'listings.html',
        listings=listings,
        urgent_spotlight=urgent_spotlight,
        search_q=search_q,
        category=category,
        district=district,
        village=village,
        min_price=min_price,
        max_price=max_price,
        min_qty=min_qty,
        max_qty=max_qty,
        urgency=urgency,
        status_filter=status_filter,
        sort_by=sort_by,
        radius_km_str=radius_km_str,
        nearby_center_name=nearby_center_name,
        lat_str=lat_str,
        lng_str=lng_str,
        has_gps=has_gps,
        total_available=total_available,
        total_urgent=total_urgent
    )


@app.route('/nearby-products')
def nearby_products_web():
    """
    Unified Nearby Location Products page for BOTH Buyers and Farmers (and Guests).
    Uses Live GPS (lat/lng) OR any of the 38 Tamil Nadu districts + Haversine radius to show:
      - Merged Nearby Products (listings + rescue_products) with real km & road transit time
      - Nearby Verified Farmers (for Buyers / Guests)
      - Nearby Buyers & Active Buyer Demand (for Farmers)
    """
    district_param = request.args.get('district', '').strip()
    search_q = request.args.get('q', '').strip()
    category = request.args.get('category', 'All').strip() or 'All'
    urgent_only = request.args.get('urgent_only', '').strip().lower() in ('1', 'true', 'on', 'yes')
    only_mine = request.args.get('only_mine', '').strip().lower() in ('1', 'true', 'on', 'yes')
    sort_by = request.args.get('sort', 'nearest').strip().lower() or 'nearest'
    raw_rad = request.args.get('radius_km')
    if raw_rad is None:
        radius_km = 150.0
        radius_km_str = '150'
    else:
        radius_km_str = raw_rad.strip()
        try:
            radius_km = float(radius_km_str) if radius_km_str != '' else 0.0
        except (ValueError, TypeError):
            radius_km = 150.0
            radius_km_str = '150'

    lat_str = request.args.get('lat', '').strip()
    lng_str = request.args.get('lng', '').strip()
    try:
        lat_param = float(lat_str) if lat_str else None
        lng_param = float(lng_str) if lng_str else None
    except (ValueError, TypeError):
        lat_param, lng_param = None, None
    has_gps = (lat_param is not None and lng_param is not None)

    if has_gps:
        nearest_d, _, _ = resolve_nearest_tn_district(lat_param, lng_param)
        c_lat, c_lng = lat_param, lng_param
        active_district = nearest_d
        center_label = f"Live GPS • Near {nearest_d}"
    elif district_param and district_param.lower() != 'all':
        c_lat, c_lng, resolved_hub = get_coordinates_for_location('', district_param)
        active_district = resolved_hub
        center_label = resolved_hub
    elif g.user and (g.user.get('district') or g.user.get('location')):
        c_lat, c_lng, resolved_hub = get_coordinates_for_location(
            g.user.get('location') or '', g.user.get('district') or 'Coimbatore'
        )
        active_district = resolved_hub
        center_label = resolved_hub
    else:
        c_lat, c_lng, resolved_hub = get_coordinates_for_location('', 'Coimbatore')
        active_district = resolved_hub
        center_label = resolved_hub

    user_role = g.user['role'] if g.user else 'guest'
    my_farmer_id = g.user['id'] if (g.user and user_role == 'farmer') else None

    conn = get_db()
    cursor = conn.cursor()

    # 1. All Merged Nearby Products (listings + rescue_products)
    products = _merge_nearby_products(
        cursor, c_lat, c_lng, radius_km,
        search_q=search_q,
        category_q='' if category == 'All' else category,
        urgent_only=urgent_only,
        sort_by=sort_by,
        my_farmer_id=my_farmer_id
    )
    if only_mine and my_farmer_id:
        products = [p for p in products if p.get('is_mine')]

    nearby_farmers = []
    nearby_buyers = []
    nearby_requirements = []
    q_l = search_q.lower()

    if user_role == 'farmer':
        # 2A. Nearby Buyers for Farmers
        cursor.execute("""
            SELECT u.id, u.name, u.phone, u.email, u.location, u.district,
                   COALESCE(
                       NULLIF(TRIM(u.user_type), ''),
                       (SELECT br.business_type FROM buyer_requirements br WHERE br.buyer_id = u.id ORDER BY br.id DESC LIMIT 1),
                       'Procurement Buyer'
                   ) AS user_type,
                   (SELECT COUNT(*) FROM buyer_requirements br WHERE br.buyer_id = u.id AND br.status IN ('Active', 'Open')) AS open_needs,
                   (SELECT COUNT(*) FROM enquiries e WHERE e.buyer_id = u.id) AS total_orders
            FROM users u
            WHERE u.role = 'buyer' AND u.is_active = 1
        """)
        for row in cursor.fetchall():
            b = dict(row)
            b_lat, b_lng, b_hub = get_coordinates_for_location(b.get('location') or '', b.get('district') or '')
            if not b.get('district'):
                b['district'] = b_hub
            dist_info = calculate_haversine_distance(c_lat, c_lng, b_lat, b_lng)
            dkm = float(dist_info.get('distance_km', 0))
            if radius_km > 0 and dkm > radius_km:
                continue
            if q_l:
                hay = f"{b.get('name','')} {b.get('user_type','')} {b.get('district','')} {b.get('location','')}".lower()
                if q_l not in hay:
                    continue
            b['distance_km'] = dkm
            b['transit_text'] = dist_info.get('transit_text', 'Same locality')
            b['user_type'] = normalize_buyer_type(b.get('user_type')) or b.get('user_type')
            nearby_buyers.append(b)
        nearby_buyers.sort(key=lambda x: (x['distance_km'], -int(x.get('open_needs') or 0)))

        # 2B. Nearby Active Buyer Requirements (Local Demand)
        cursor.execute("""
            SELECT br.*, u.name AS registered_buyer_name, u.phone AS buyer_phone,
                   u.district AS buyer_district, u.user_type AS buyer_type
            FROM buyer_requirements br
            LEFT JOIN users u ON br.buyer_id = u.id
            WHERE br.status IN ('Active', 'Open')
            ORDER BY br.created_at DESC
            LIMIT 60
        """)
        for row in cursor.fetchall():
            req = dict(row)
            r_dist = req.get('district') or req.get('buyer_district') or ''
            r_town = req.get('village_town') or ''
            r_lat, r_lng, _ = get_coordinates_for_location(r_town, r_dist)
            dist_info = calculate_haversine_distance(c_lat, c_lng, r_lat, r_lng)
            dkm = float(dist_info.get('distance_km', 0))
            if radius_km > 0 and dkm > radius_km:
                continue
            if q_l:
                hay = f"{req.get('crop_name','')} {req.get('buyer_name','')} {req.get('registered_buyer_name','')} {r_dist} {r_town}".lower()
                if q_l not in hay:
                    continue
            req['buyer_name'] = req.get('buyer_name') or req.get('registered_buyer_name') or 'Buyer'
            req['business_type'] = normalize_buyer_type(req.get('business_type') or req.get('buyer_type')) or 'Commercial Buyer'
            req['distance_km'] = dkm
            req['transit_text'] = dist_info.get('transit_text', 'Same locality')
            nearby_requirements.append(req)
        nearby_requirements.sort(key=lambda x: x['distance_km'])
    else:
        # 2C. Nearby Farmers for Buyers / Guests / Admin
        all_for_center = _merge_nearby_products(cursor, c_lat, c_lng, 0, sort_by='nearest')
        farmer_closest_prod = {}
        for p in all_for_center:
            fid = p.get('farmer_id')
            if fid and fid not in farmer_closest_prod:
                farmer_closest_prod[fid] = p

        cursor.execute("""
            SELECT u.id, u.name, u.phone, u.location, u.district,
                   u.is_verified_seller, u.seller_auth_id,
                   (
                       (SELECT COUNT(*) FROM listings l WHERE l.farmer_id = u.id AND l.status = 'Available') +
                       (SELECT COUNT(*) FROM rescue_products rp WHERE rp.farmer_id = u.id AND rp.status IN ('Available', 'Partially Reserved'))
                   ) AS active_lots,
                   (SELECT COALESCE(AVG(br.rating), 4.8) FROM buyer_reviews br WHERE br.farmer_id = u.id) AS avg_rating,
                   (SELECT COUNT(*) FROM buyer_reviews br WHERE br.farmer_id = u.id) AS review_count,
                   (SELECT GROUP_CONCAT(DISTINCT l.crop_name) FROM listings l WHERE l.farmer_id = u.id AND l.status = 'Available') AS top_crops,
                   (SELECT sv.farm_name FROM seller_verifications sv WHERE sv.farmer_id = u.id ORDER BY sv.id DESC LIMIT 1) AS farm_name,
                   (SELECT sv.farm_lat FROM seller_verifications sv WHERE sv.farmer_id = u.id ORDER BY sv.id DESC LIMIT 1) AS farm_lat,
                   (SELECT sv.farm_lng FROM seller_verifications sv WHERE sv.farmer_id = u.id ORDER BY sv.id DESC LIMIT 1) AS farm_lng
            FROM users u
            WHERE u.role = 'farmer' AND u.is_active = 1
        """)
        for row in cursor.fetchall():
            f = dict(row)
            f_lat, f_lng = f.get('farm_lat'), f.get('farm_lng')
            if f_lat is None or f_lng is None:
                f_lat, f_lng, f_hub = get_coordinates_for_location(f.get('location') or '', f.get('district') or '')
                if not f.get('district'):
                    f['district'] = f_hub
            dist_info = calculate_haversine_distance(c_lat, c_lng, f_lat, f_lng)
            dkm = float(dist_info.get('distance_km', 0))
            cp = farmer_closest_prod.get(f['id'])
            if cp and cp['distance_km'] < dkm:
                dkm = cp['distance_km']
                dist_info = {'distance_km': dkm, 'transit_text': cp['transit_text']}
                f['district'] = cp.get('district') or f.get('district')
            if radius_km > 0 and dkm > radius_km:
                continue
            if q_l:
                hay = f"{f.get('name','')} {f.get('farm_name','')} {f.get('district','')} {f.get('top_crops','')}".lower()
                if q_l not in hay:
                    continue
            f['distance_km'] = dkm
            f['transit_text'] = dist_info.get('transit_text', 'Same locality')
            f['avg_rating'] = round(float(f.get('avg_rating') or 4.8), 1)
            f['top_crops_list'] = [c.strip() for c in str(f.get('top_crops') or '').split(',') if c.strip()][:4]
            nearby_farmers.append(f)
        nearby_farmers.sort(key=lambda x: (x['distance_km'], -(1 if x.get('is_verified_seller') else 0), -int(x.get('active_lots') or 0)))

    conn.close()

    return render_template(
        'nearby_products.html',
        products=products[:60],
        nearby_farmers=nearby_farmers[:24],
        nearby_buyers=nearby_buyers[:24],
        nearby_requirements=nearby_requirements[:24],
        user_role=user_role,
        active_district=active_district,
        center_label=center_label,
        has_gps=has_gps,
        lat_str=lat_str,
        lng_str=lng_str,
        radius_km=radius_km,
        radius_km_str=radius_km_str,
        search_q=search_q,
        category=category,
        urgent_only=urgent_only,
        only_mine=only_mine,
        sort_by=sort_by,
        districts=sorted(list(TN_DISTRICT_COORDINATES.keys()))
    )

@app.route('/listing/<int:listing_id>', endpoint='listing_detail')
@app.route('/listing/<int:listing_id>', endpoint='view_listing')
def listing_detail(listing_id):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT l.*, u.email as farmer_email, u.user_type as farmer_type, u.created_at as farmer_joined
        FROM listings l
        JOIN users u ON l.farmer_id = u.id
        WHERE l.id = ?
    """, (listing_id,))
    listing = cursor.fetchone()

    if not listing:
        conn.close()
        flash("The requested produce listing was not found.", "danger")
        return redirect(url_for('browse_listings'))

    days_since_harvest = None
    try:
        h_date = datetime.strptime(str(listing['harvest_date']).split()[0], '%Y-%m-%d').date()
        days_since_harvest = (date.today() - h_date).days
    except Exception:
        pass

    cursor.execute("""
        SELECT * FROM listings 
        WHERE category = ? AND id != ? AND status = 'Available'
        ORDER BY created_at DESC LIMIT 3
    """, (listing['category'], listing_id))
    related_listings = cursor.fetchall()

    # AI Freshness Prediction
    freshness = predict_freshness(listing['crop_name'], listing['harvest_date'], listing['storage_condition'] or 'ambient')

    # AI Price Recommendation
    price_rec = recommend_smart_price(
        listing['crop_name'],
        listing['quantity'],
        freshness.get('freshness_score', 80),
        asking_price=listing['price_per_unit'],
        conn=conn
    )

    # Buyer distance calculation & favorite status
    buyer_distance_km = None
    is_favorited = False
    if g.user and g.user['role'] == 'buyer':
        is_favorited = is_farmer_favorited(g.user['id'], listing['farmer_id'], conn)
        user_keys = g.user.keys()
        buyer_lat = g.user['latitude'] if 'latitude' in user_keys else None
        buyer_lng = g.user['longitude'] if 'longitude' in user_keys else None
        if not buyer_lat and g.user['location']:
            user_dist = g.user['district'] if 'district' in user_keys else ''
            b_coords = get_coordinates_for_location(g.user['location'], user_dist or '')
            if b_coords:
                buyer_lat, buyer_lng = b_coords[0], b_coords[1]
        
        listing_lat = listing['latitude']
        listing_lng = listing['longitude']
        if not listing_lat:
            l_coords = get_coordinates_for_location(listing['village_town'], listing['district'])
            if l_coords:
                listing_lat, listing_lng = l_coords[0], l_coords[1]

        if buyer_lat and listing_lat:
            dist_res = calculate_haversine_distance(buyer_lat, buyer_lng, listing_lat, listing_lng)
            buyer_distance_km = dist_res['distance_km'] if isinstance(dist_res, dict) else dist_res

    conn.close()

    days_old, age_text = calculate_listing_age(listing['created_at'])
    urgency_info = get_listing_urgency_info(listing)
    available_stock = get_available_stock(listing_id)
    benchmark_price = get_crop_benchmark_price(listing['crop_name'], listing['district'])

    # Customer Reviews & Ratings for this Produce / Farmer
    product_reviews = get_product_reviews(product_id=listing_id, crop_name=listing['crop_name'], farmer_id=listing['farmer_id'])
    rating_summary = get_product_rating_summary(product_id=listing_id, crop_name=listing['crop_name'], farmer_id=listing['farmer_id'])
    is_eligible, already_reviewed, existing_review, review_context = False, False, None, {}
    if g.user and g.user.get('role') == 'buyer':
        is_eligible, already_reviewed, existing_review, review_context = is_buyer_eligible_for_product_review(
            buyer_id=g.user['id'],
            product_id=listing_id,
            crop_name=listing['crop_name'],
            farmer_id=listing['farmer_id']
        )

    return render_template(
        'listing_detail.html',
        listing=listing,
        days_old=days_old,
        age_text=age_text,
        days_since_harvest=days_since_harvest,
        urgency_info=urgency_info,
        needs_attn=urgency_info['is_urgent'],
        related_listings=related_listings,
        freshness=freshness,
        price_rec=price_rec,
        buyer_distance_km=buyer_distance_km,
        is_favorited=is_favorited,
        available_stock=available_stock,
        benchmark_price=benchmark_price,
        reviews=product_reviews,
        rating_summary=rating_summary,
        is_eligible_to_review=is_eligible,
        already_reviewed=already_reviewed,
        existing_review=existing_review,
        review_context=review_context,
        product_title=listing['crop_name'],
        product_farmer_id=listing['farmer_id'],
        product_farmer_name=listing['farmer_name'],
        product_thumb=listing['photo']
    )

# ==========================================
# Authentication Helpers & Core Handlers
# ==========================================

def _role_dashboard_endpoint(role):
    r = (role or '').lower().strip()
    if r == 'farmer':
        return 'farmer_dashboard'
    elif r == 'buyer':
        return 'buyer_dashboard'
    elif r == 'admin':
        return 'admin_dashboard'
    return 'login'

def _make_auth_response(user, target_endpoint, remember_me=False, flash_msg=None):
    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_role'] = user['role']
    token = auth_service.generate_jwt_token(user['id'], user['email'], user['role'], days=30 if remember_me else 7)
    if flash_msg:
        flash(flash_msg, "success")
    resp = make_response(redirect(url_for(target_endpoint)))
    max_age = 60 * 60 * 24 * (30 if remember_me else 7)
    resp.set_cookie('farmfresh_auth_token', token, max_age=max_age, httponly=True, samesite='Lax')
    return resp

def _authenticate_credentials(email, password, expected_role=None):
    if not email or not password:
        return False, "Please enter both email address and password.", None

    user = auth_service.get_user_by_email(email)
    if not user:
        return False, "Invalid email address or password.", None

    if not auth_service.verify_password(password, user['password_hash']):
        return False, "Invalid email address or password.", None

    if user.get('is_active') == 0:
        return False, "Your account has been deactivated by administrator. Please contact support.", None

    actual_role = (user.get('role') or '').lower().strip()
    if expected_role and expected_role.lower().strip() != actual_role:
        role_label = actual_role.capitalize()
        return False, f"This account is registered as a {role_label}. Please use the {role_label} login tab.", None

    return True, None, user

def _perform_registration(data, target_role):
    # Strictly reject admin role
    if target_role == 'admin' or (data.get('role') or '').strip().lower() == 'admin':
        return False, "Admin accounts cannot be registered publicly.", None

    name = data.get('name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    confirm_password = data.get('confirm_password', '')
    phone = data.get('phone', '').strip()
    location = data.get('location', '').strip()
    pin_code = data.get('pin_code', '').strip()
    user_type = data.get('user_type', '').strip()
    terms = data.get('terms')

    if not name or len(name) < 2:
        return False, "Please enter your full name (minimum 2 characters).", None
    if not email or '@' not in email or '.' not in email:
        return False, "Please enter a valid email address.", None
    if not phone or len(phone) < 10:
        return False, "Please provide a valid 10-digit mobile number.", None
    if not password or len(password) < 6:
        return False, "Password must be at least 6 characters long.", None
    if password != confirm_password:
        return False, "Passwords do not match.", None
    if not terms and 'terms' in data:
        return False, "You must agree to the Terms & Conditions and zero-waste policy.", None

    existing = auth_service.get_user_by_email(email)
    if existing:
        return False, f"An account with email '{email}' already exists. Please log in instead.", None

    # Enforce Email OTP Verification for live registrations (bypass if testing config or already verified)
    is_testing = app.config.get('TESTING', False)
    entered_otp = str(data.get('otp_code') or '').strip()
    is_verified_in_db = email_service.is_email_otp_verified(email)
    flag_verified = str(data.get('email_otp_verified', '')).lower() in ('1', 'true')

    if not is_testing:
        # If user entered an OTP code directly without clicking "Verify OTP" button first
        if not is_verified_in_db and entered_otp:
            ok_otp, otp_err = email_service.verify_registration_otp(email, entered_otp)
            if ok_otp:
                is_verified_in_db = True
            else:
                return False, f"Email OTP verification failed: {otp_err}", None

        if not (is_verified_in_db or flag_verified):
            return False, "Please verify your email address using the 6-digit OTP code before creating your account.", None

    ok, user_or_err = auth_service.create_user_account(
        name=name,
        email=email,
        plain_password=password,
        role=target_role,
        phone=phone,
        location=location,
        pin_code=pin_code,
        user_type=user_type
    )

    if not ok:
        return False, str(user_or_err), None

    user = user_or_err

    # Mark email as verified in database upon successful OTP registration
    if is_testing or is_verified_in_db or flag_verified:
        try:
            conn = get_db()
            conn.cursor().execute("UPDATE users SET email_verified = 1 WHERE id = ?", (user['id'],))
            conn.commit()
            conn.close()
            user['email_verified'] = 1
        except Exception as db_err:
            print(f"[Set Email Verified Error] {db_err}")

    if target_role == 'farmer':
        create_notification(
            user['id'],
            f"🌾 Welcome New Seller, {name}!",
            "Your Seller account is active! Complete Seller Verification and list your fresh produce for sale to connect directly with verified Tamil Nadu buyers.",
            "success",
            url_for('farmer_dashboard')
        )
    else:
        create_notification(
            user['id'],
            f"👋 Welcome to FarmFresh Rescue, {name}!",
            "Your Buyer account is ready! Explore Urgent Harvest Rescue deals, fresh farm produce, and instant Scan & Pay UPI QR or Razorpay checkout.",
            "success",
            url_for('buyer_dashboard')
        )

    # Notify platform administrators about new seller / buyer signup
    try:
        conn_adm = get_db()
        admins = conn_adm.cursor().execute("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").fetchall()
        conn_adm.close()
        role_label = "New Seller (Farmer)" if target_role == 'farmer' else "New User (Buyer)"
        for adm in admins:
            create_notification(
                adm['id'],
                f"🆕 {role_label} Joined: {name}",
                f"{name} ({email}) registered as a {role_label} from {district or location or 'Tamil Nadu'}.",
                "info",
                url_for('admin_dashboard')
            )
    except Exception:
        pass
    log_activity("User Registered", f"New {target_role} registered: {name} ({email})", email)

    # Dispatch Role-Tailored HTML Welcome Email for first-time registration
    try:
        email_service.send_welcome_email(
            user_email=user['email'],
            user_name=user['name'],
            role=target_role,
            base_url=request.host_url
        )
    except Exception as w_err:
        print(f"[Welcome Email Dispatch Error] {w_err}")

    # Generate email verification token and trigger verification email dispatch
    try:
        verif_token = generate_user_email_verification_token(user['id'])
        if verif_token:
            email_service.send_verification_email(
                user_email=user['email'],
                user_name=user['name'],
                token=verif_token,
                base_url=request.host_url
            )
    except Exception as em_err:
        print(f"[Verification Email Dispatch Error] {em_err}")
    return True, None, user

# ==========================================
# Authentication Web Routes
# ==========================================

def get_admin_secret_code():
    """Return the configured Admin Secret Access Code required for administrator login."""
    return (os.environ.get('ADMIN_SECRET_CODE') or 'FFR-ADMIN-2026').strip()

def verify_admin_secret_code(provided_code):
    """Constant-time verification of the Admin Secret Access Code."""
    import hmac
    expected = get_admin_secret_code()
    provided = (provided_code or '').strip()
    if not provided or not expected:
        return False
    return hmac.compare_digest(provided, expected)

@app.route('/login', methods=['GET', 'POST'])
def login():
    if g.user:
        return redirect(url_for(_role_dashboard_endpoint(g.user['role'])))

    if request.method == 'POST':
        return login_post()

    active_role = request.args.get('role', 'farmer').lower()
    if active_role not in ['farmer', 'buyer']:
        active_role = 'farmer'
    return render_template('login.html', active_role=active_role)

@app.route('/login_post', methods=['POST'])
def login_post():
    if g.user:
        return redirect(url_for(_role_dashboard_endpoint(g.user['role'])))

    email = request.form.get('email', '').strip().lower()
    password = request.form.get('password', '')
    expected_role = request.form.get('role', '').strip().lower()
    admin_secret_code = request.form.get('admin_secret_code', '').strip()
    remember_me = bool(request.form.get('remember_me'))
    next_url = request.form.get('next') or request.args.get('next')

    # Enforce Secret Access Code for Administrator login
    if expected_role == 'admin':
        if not verify_admin_secret_code(admin_secret_code):
            log_activity("Admin Login Blocked", f"Invalid secret code attempt for {email or 'unknown'}", email or 'anonymous')
            flash("Invalid Admin Secret Access Code. Access denied.", "danger")
            return render_template('admin_login.html', email=email), 403

        ok, err_msg, user = _authenticate_credentials(email, password, 'admin')
        if not ok:
            flash(err_msg, "danger")
            return render_template('admin_login.html', email=email), 401
    else:
        if expected_role not in ['farmer', 'buyer']:
            expected_role = 'farmer'
        ok, err_msg, user = _authenticate_credentials(email, password, expected_role)
        if not ok or user['role'] == 'admin':
            flash(err_msg if not ok else "Invalid email or password for this portal.", "danger")
            return render_template('login.html', active_role=expected_role, email=email)

    log_activity("User Logged In", f"{user['role'].capitalize()} logged in: {user['email']}", user['email'])
    target_endpoint = _role_dashboard_endpoint(user['role'])
    
    if next_url and next_url.startswith('/'):
        # Verify next_url doesn't cross forbidden boundaries
        if '/admin' in next_url and user['role'] != 'admin':
            pass
        elif '/farmer' in next_url and user['role'] != 'farmer':
            pass
        elif '/buyer' in next_url and user['role'] != 'buyer':
            pass
        else:
            session['user_id'] = user['id']
            session['user_name'] = user['name']
            session['user_role'] = user['role']
            token = auth_service.generate_jwt_token(user['id'], user['email'], user['role'], days=30 if remember_me else 7)
            flash(f"Welcome back, {user['name']}!", "success")
            resp = make_response(redirect(next_url))
            max_age = 60 * 60 * 24 * (30 if remember_me else 7)
            resp.set_cookie('farmfresh_auth_token', token, max_age=max_age, httponly=True, samesite='Lax')
            return resp

    return _make_auth_response(user, target_endpoint, remember_me=remember_me, flash_msg=f"Welcome back, {user['name']}!")

@app.route('/login/farmer')
def login_farmer():
    return redirect(url_for('login', role='farmer'))

@app.route('/login/buyer')
def login_buyer():
    return redirect(url_for('login', role='buyer'))

@app.route('/login/admin')
@app.route('/admin/login')
def login_admin():
    if g.user and g.user['role'] == 'admin':
        return redirect(url_for('admin_dashboard'))
    return render_template('admin_login.html')

@app.route('/register', methods=['GET', 'POST'])
def register():
    if g.user:
        return redirect(url_for(_role_dashboard_endpoint(g.user['role'])))

    if request.method == 'POST':
        return register_post()

    active_role = request.args.get('role', 'farmer').lower()
    if active_role not in ['farmer', 'buyer']:
        active_role = 'farmer'
    return render_template('register.html', active_role=active_role)

@app.route('/register_post', methods=['POST'])
def register_post():
    if g.user:
        return redirect(url_for(_role_dashboard_endpoint(g.user['role'])))

    role = request.form.get('role', 'farmer').strip().lower()
    if role not in ['farmer', 'buyer']:
        flash("Admin accounts cannot be registered publicly.", "danger")
        return render_template('register.html', active_role='farmer', **request.form)

    ok, err_msg, user = _perform_registration(request.form, role)
    if not ok:
        flash(err_msg, "danger")
        return render_template('register.html', active_role=role, **request.form)

    target_endpoint = 'farmer_dashboard' if role == 'farmer' else 'buyer_dashboard'
    return _make_auth_response(
        user, target_endpoint, remember_me=False,
        flash_msg=f"Welcome to FarmFresh Rescue, {user['name']}! Your {role.capitalize()} account has been created."
    )

@app.route('/register/farmer')
def register_farmer():
    return render_template('register.html', active_role='farmer')

@app.route('/register/buyer')
def register_buyer():
    return render_template('register.html', active_role='buyer')

@app.route('/verify-email/<token>')
def verify_email_route(token):
    ok, msg, user = verify_user_email_by_token(token)
    if ok:
        flash(f"🎉 {msg}", "success")
        log_activity("Email Verified", f"User {user['email']} verified email address via link", user['email'])
        if g.user:
            return redirect(url_for(_role_dashboard_endpoint(g.user['role'])))
        return redirect(url_for('login'))
    else:
        flash(f"⚠️ {msg}", "danger")
        return redirect(url_for('login'))

@app.route('/resend-verification', methods=['GET', 'POST'])
def resend_verification_route():
    email = None
    if request.method == 'POST':
        email = request.form.get('email', '').strip().lower()
    elif g.user:
        email = g.user.get('email')

    if not email:
        flash("Please provide your registered email address to resend verification.", "warning")
        return redirect(url_for('login'))

    user = auth_service.get_user_by_email(email)
    if not user:
        flash("No account found with that email address.", "danger")
        return redirect(url_for('login'))

    if user.get('email_verified') == 1:
        flash("Your email address is already verified! You can log in.", "info")
        return redirect(url_for('login'))

    token = generate_user_email_verification_token(user['id'])
    if token:
        success, send_msg = email_service.send_verification_email(
            user_email=user['email'],
            user_name=user['name'],
            token=token,
            base_url=request.host_url
        )
        flash(f"✉️ Verification email sent to {email}. Please check your inbox and spam folder.", "success")
    else:
        flash("Failed to generate verification token. Please try again.", "danger")

    if g.user:
        return redirect(url_for(_role_dashboard_endpoint(g.user['role'])))
    return redirect(url_for('login'))


TAMIL_NADU_DISTRICTS = [
    "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri",
    "Dindigul", "Erode", "Kallakurichi", "Kanchipuram", "Kanyakumari", "Karur",
    "Krishnagiri", "Madurai", "Mayiladuthurai", "Nagapattinam", "Namakkal", "Nilgiris",
    "Perambalur", "Pudukkottai", "Ramanathapuram", "Ranipet", "Salem", "Sivaganga",
    "Tenkasi", "Thanjavur", "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli",
    "Tirupathur", "Tiruppur", "Tiruvallur", "Tiruvannamalai", "Tiruvarur", "Vellore",
    "Viluppuram", "Virudhunagar"
]

@app.route('/profile', methods=['GET', 'POST'])
@login_required
def profile_view():
    """
    User Profile & Account Details View.
    Allows viewing user details, editing profile, updating password, and logging out.
    """
    user_id = g.user['id']
    conn = get_db()
    cursor = conn.cursor()

    if request.method == 'POST':
        action = request.form.get('action', 'update_profile')

        if action == 'update_profile':
            name = request.form.get('name', '').strip()
            phone = request.form.get('phone', '').strip()
            location = request.form.get('location', '').strip()
            district = request.form.get('district', '').strip()
            pin_code = request.form.get('pin_code', '').strip()

            if not name:
                flash("Name cannot be empty.", "danger")
                return redirect(url_for('profile_view'))

            clean_phone = re.sub(r'[\s\-\+]', '', phone)
            if clean_phone and len(clean_phone) > 10 and clean_phone.startswith('91'):
                clean_phone = clean_phone[2:]
            if clean_phone and (len(clean_phone) != 10 or not clean_phone.isdigit()):
                flash("Please provide a valid 10-digit Indian phone number.", "warning")
                return redirect(url_for('profile_view'))

            try:
                cursor.execute("""
                    UPDATE users 
                    SET name = ?, phone = ?, location = ?, district = ?, pin_code = ?
                    WHERE id = ?
                """, (name, clean_phone or phone, location, district, pin_code, user_id))
                conn.commit()

                # If farmer, update name and contact on active listings as well
                if g.user['role'] == 'farmer':
                    cursor.execute("""
                        UPDATE listings 
                        SET farmer_name = ?, farmer_phone = ?, village_town = ?, district = ?
                        WHERE farmer_id = ?
                    """, (name, clean_phone or phone, location, district, user_id))
                    conn.commit()

                session['user_name'] = name
                flash("Profile details updated successfully!", "success")
            except Exception as e:
                conn.rollback()
                flash(f"Failed to update profile: {e}", "danger")

            return redirect(url_for('profile_view'))

        elif action == 'change_password':
            current_pw = request.form.get('current_password', '')
            new_pw = request.form.get('new_password', '')
            confirm_pw = request.form.get('confirm_password', '')

            cursor.execute("SELECT password_hash FROM users WHERE id = ?", (user_id,))
            user_row = cursor.fetchone()

            if not user_row or not auth_service.verify_password(current_pw, user_row['password_hash']):
                flash("Current password is incorrect.", "danger")
                return redirect(url_for('profile_view'))

            if len(new_pw) < 6:
                flash("New password must be at least 6 characters long.", "warning")
                return redirect(url_for('profile_view'))

            if new_pw != confirm_pw:
                flash("New password and confirmation do not match.", "warning")
                return redirect(url_for('profile_view'))

            try:
                new_hash = auth_service.hash_password(new_pw)
                cursor.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_hash, user_id))
                conn.commit()
                flash("Password updated successfully! Please use your new password next time you log in.", "success")
            except Exception as e:
                conn.rollback()
                flash(f"Failed to update password: {e}", "danger")

            return redirect(url_for('profile_view'))

    # GET Request: Fetch user record and computed activity statistics
    cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
    user_data = cursor.fetchone()
    if not user_data:
        flash("User record not found.", "danger")
        return redirect(url_for('index'))

    stats = {}
    if user_data['role'] == 'farmer':
        cursor.execute("SELECT COUNT(*) as count FROM listings WHERE farmer_id = ?", (user_id,))
        stats['total_listings'] = cursor.fetchone()['count']
        cursor.execute("SELECT COUNT(*) as count FROM listings WHERE farmer_id = ? AND status = 'Available'", (user_id,))
        stats['active_listings'] = cursor.fetchone()['count']
        cursor.execute("""
            SELECT COUNT(*) as count FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            WHERE l.farmer_id = ?
        """, (user_id,))
        stats['total_orders'] = cursor.fetchone()['count']
        cursor.execute("""
            SELECT COUNT(*) as count FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            WHERE l.farmer_id = ? AND e.status IN ('Completed', 'Delivered')
        """, (user_id,))
        stats['completed_orders'] = cursor.fetchone()['count']
    elif user_data['role'] == 'buyer':
        cursor.execute("SELECT COUNT(*) as count FROM enquiries WHERE buyer_id = ?", (user_id,))
        stats['total_orders'] = cursor.fetchone()['count']
        cursor.execute("SELECT COUNT(*) as count FROM enquiries WHERE buyer_id = ? AND status IN ('Completed', 'Delivered')", (user_id,))
        stats['completed_orders'] = cursor.fetchone()['count']
        cursor.execute("SELECT COUNT(*) as count FROM buyer_requirements WHERE buyer_id = ?", (user_id,))
        stats['posted_requirements'] = cursor.fetchone()['count']
    else:
        cursor.execute("SELECT COUNT(*) as count FROM users")
        stats['total_users'] = cursor.fetchone()['count']
        cursor.execute("SELECT COUNT(*) as count FROM listings")
        stats['total_listings'] = cursor.fetchone()['count']

    conn.close()

    return render_template(
        'profile.html',
        user=dict(user_data),
        stats=stats,
        districts=TAMIL_NADU_DISTRICTS
    )


@app.route('/logout', methods=['GET', 'POST'])
def logout():
    session.clear()
    flash("You have been successfully logged out. Have a productive day!", "info")
    resp = make_response(redirect(url_for('login')))
    resp.delete_cookie('farmfresh_auth_token')
    return resp

@app.route('/forgot-password', methods=['GET', 'POST'])
def forgot_password():
    role_param = request.args.get('role', 'farmer').lower()
    if request.method == 'POST':
        email = request.form.get('email', '').strip().lower()
        if not email or '@' not in email:
            flash("Please enter a valid email address.", "danger")
            return render_template('forgot_password.html', email=email, active_role=role_param)

        ok, token = auth_service.generate_password_reset_token(email)
        # Always display friendly non-leaking message
        flash("If an account exists with this email address, a password reset link has been generated.", "info")
        test_url = url_for('reset_password_view', token=token, _external=True) if ok else None
        return render_template('forgot_password.html', email=email, active_role=role_param, test_reset_url=test_url)

    return render_template('forgot_password.html', active_role=role_param)

@app.route('/reset-password/<token>', methods=['GET', 'POST'])
def reset_password_view(token):
    if request.method == 'POST':
        new_password = request.form.get('password', '')
        confirm_password = request.form.get('confirm_password', '')

        if not new_password or len(new_password) < 6:
            flash("Password must be at least 6 characters long.", "danger")
            return render_template('reset_password.html', token=token)

        if new_password != confirm_password:
            flash("Passwords do not match.", "danger")
            return render_template('reset_password.html', token=token)

        ok, msg = auth_service.reset_password_with_token(token, new_password)
        if ok:
            flash("Your password has been reset successfully! Please log in with your new password.", "success")
            return redirect(url_for('login'))
        else:
            flash(msg or "Invalid or expired password reset link.", "danger")
            return render_template('reset_password.html', token=token)

    return render_template('reset_password.html', token=token)

# ==========================================
# REST API Authentication Endpoints
# ==========================================

@app.route('/api/auth/send-registration-otp', methods=['POST'])
def api_send_registration_otp():
    """Generate and dispatch a 6-digit verification code to the requested email address."""
    data = request.get_json(silent=True) or request.form or {}
    email = (data.get('email') or '').strip().lower()
    name = (data.get('name') or 'Valued Member').strip()

    if not email or '@' not in email or '.' not in email:
        return jsonify({'success': False, 'message': 'Please enter a valid email address.'}), 400

    existing = auth_service.get_user_by_email(email)
    if existing:
        return jsonify({'success': False, 'message': f"An account with email '{email}' already exists. Please log in instead."}), 400

    res = email_service.generate_and_send_registration_otp(email, name)
    ok = res[0]
    msg = res[1]
    otp = res[2]
    is_fallback = getattr(res, 'is_fallback', False)

    status_code = 200 if ok else 400
    return jsonify({
        'success': ok,
        'message': msg,
        'otp_code': otp if is_fallback else None,
        'is_fallback': is_fallback
    }), status_code

@app.route('/api/auth/verify-registration-otp', methods=['POST'])
def api_verify_registration_otp():
    """Validate submitted 6-digit OTP code against registration_otps records."""
    data = request.get_json(silent=True) or request.form or {}
    email = (data.get('email') or '').strip().lower()
    otp_code = (data.get('otp_code') or '').strip()

    if not email:
        return jsonify({'success': False, 'message': 'Email address is required.'}), 400
    if not otp_code or len(otp_code) != 6:
        return jsonify({'success': False, 'message': 'Please enter a valid 6-digit OTP code.'}), 400

    ok, msg = email_service.verify_registration_otp(email, otp_code)
    status_code = 200 if ok else 400
    return jsonify({
        'success': ok,
        'message': msg
    }), status_code

@app.route('/api/auth/register/farmer', methods=['POST'])
def api_register_farmer():
    data = request.get_json(silent=True) or request.form
    ok, err, user = _perform_registration(data, 'farmer')
    if not ok:
        return jsonify({'success': False, 'error': err}), 400
    token = auth_service.generate_jwt_token(user['id'], user['email'], 'farmer', days=7)
    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_role'] = 'farmer'
    resp = make_response(jsonify({
        'success': True,
        'message': 'Farmer registered successfully',
        'token': token,
        'user': {
            'id': user['id'],
            'name': user['name'],
            'email': user['email'],
            'role': 'farmer',
            'phone': user['phone']
        },
        'redirect': url_for('farmer_dashboard')
    }), 201)
    resp.set_cookie('farmfresh_auth_token', token, max_age=60*60*24*7, httponly=True, samesite='Lax')
    return resp

@app.route('/api/auth/register/buyer', methods=['POST'])
def api_register_buyer():
    data = request.get_json(silent=True) or request.form
    ok, err, user = _perform_registration(data, 'buyer')
    if not ok:
        return jsonify({'success': False, 'error': err}), 400
    token = auth_service.generate_jwt_token(user['id'], user['email'], 'buyer', days=7)
    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_role'] = 'buyer'
    resp = make_response(jsonify({
        'success': True,
        'message': 'Buyer registered successfully',
        'token': token,
        'user': {
            'id': user['id'],
            'name': user['name'],
            'email': user['email'],
            'role': 'buyer',
            'phone': user['phone']
        },
        'redirect': url_for('buyer_dashboard')
    }), 201)
    resp.set_cookie('farmfresh_auth_token', token, max_age=60*60*24*7, httponly=True, samesite='Lax')
    return resp

@app.route('/api/auth/login/farmer', methods=['POST'])
def api_login_farmer():
    data = request.get_json(silent=True) or request.form
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    remember_me = bool(data.get('remember_me'))
    ok, err, user = _authenticate_credentials(email, password, 'farmer')
    if not ok:
        return jsonify({'success': False, 'error': err}), 401
    token = auth_service.generate_jwt_token(user['id'], user['email'], 'farmer', days=30 if remember_me else 7)
    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_role'] = 'farmer'
    resp = make_response(jsonify({
        'success': True,
        'message': 'Farmer authenticated successfully',
        'token': token,
        'user': {
            'id': user['id'],
            'name': user['name'],
            'email': user['email'],
            'role': 'farmer',
            'phone': user['phone']
        },
        'redirect': url_for('farmer_dashboard')
    }))
    max_age = 60 * 60 * 24 * (30 if remember_me else 7)
    resp.set_cookie('farmfresh_auth_token', token, max_age=max_age, httponly=True, samesite='Lax')
    return resp

@app.route('/api/auth/login/buyer', methods=['POST'])
def api_login_buyer():
    data = request.get_json(silent=True) or request.form
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    remember_me = bool(data.get('remember_me'))
    ok, err, user = _authenticate_credentials(email, password, 'buyer')
    if not ok:
        return jsonify({'success': False, 'error': err}), 401
    token = auth_service.generate_jwt_token(user['id'], user['email'], 'buyer', days=30 if remember_me else 7)
    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_role'] = 'buyer'
    resp = make_response(jsonify({
        'success': True,
        'message': 'Buyer authenticated successfully',
        'token': token,
        'user': {
            'id': user['id'],
            'name': user['name'],
            'email': user['email'],
            'role': 'buyer',
            'phone': user['phone']
        },
        'redirect': url_for('buyer_dashboard')
    }))
    max_age = 60 * 60 * 24 * (30 if remember_me else 7)
    resp.set_cookie('farmfresh_auth_token', token, max_age=max_age, httponly=True, samesite='Lax')
    return resp

@app.route('/api/auth/login/admin', methods=['POST'])
def api_login_admin():
    data = request.get_json(silent=True) or request.form
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    admin_secret_code = data.get('admin_secret_code', '').strip()
    remember_me = bool(data.get('remember_me'))
    if not verify_admin_secret_code(admin_secret_code):
        return jsonify({'success': False, 'error': 'Invalid Admin Secret Access Code'}), 403
    ok, err, user = _authenticate_credentials(email, password, 'admin')
    if not ok:
        return jsonify({'success': False, 'error': err}), 401
    token = auth_service.generate_jwt_token(user['id'], user['email'], 'admin', days=30 if remember_me else 7)
    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_role'] = 'admin'
    resp = make_response(jsonify({
        'success': True,
        'message': 'Administrator authenticated successfully',
        'token': token,
        'user': {
            'id': user['id'],
            'name': user['name'],
            'email': user['email'],
            'role': 'admin'
        },
        'redirect': url_for('admin_dashboard')
    }))
    max_age = 60 * 60 * 24 * (30 if remember_me else 7)
    resp.set_cookie('farmfresh_auth_token', token, max_age=max_age, httponly=True, samesite='Lax')
    return resp

@app.route('/api/auth/logout', methods=['POST'])
def api_logout():
    session.clear()
    resp = make_response(jsonify({
        'success': True,
        'message': 'Logged out successfully',
        'redirect': url_for('login')
    }))
    resp.delete_cookie('farmfresh_auth_token')
    return resp

@app.route('/api/auth/me', methods=['GET'])
def api_auth_me():
    if not g.user:
        return jsonify({'authenticated': False, 'user': None}), 401
    return jsonify({
        'authenticated': True,
        'user': {
            'id': g.user['id'],
            'name': g.user['name'],
            'email': g.user['email'],
            'role': g.user['role'],
            'phone': g.user['phone'],
            'location': g.user['location'],
            'user_type': g.user.get('user_type', '')
        }
    })

@app.route('/api/auth/forgot-password', methods=['POST'])
def api_forgot_password():
    data = request.get_json(silent=True) or request.form
    email = data.get('email', '').strip().lower()
    if not email or '@' not in email:
        return jsonify({'error': 'Valid email is required'}), 400
    ok, token = auth_service.generate_password_reset_token(email)
    return jsonify({
        'success': True,
        'message': 'If the email exists, a password reset token has been generated.',
        'token': token if ok else None
    })

@app.route('/api/auth/reset-password', methods=['POST'])
def api_reset_password():
    data = request.get_json(silent=True) or request.form
    token = data.get('token', '').strip()
    new_pw = data.get('password', '')
    if not token or not new_pw or len(new_pw) < 6:
        return jsonify({'error': 'Token and new password (min 6 characters) required'}), 400
    ok, msg = auth_service.reset_password_with_token(token, new_pw)
    if not ok:
        return jsonify({'success': False, 'error': msg}), 400
    return jsonify({'success': True, 'message': 'Password has been updated successfully'})

# ==========================================
# Farmer Listings CRUD Routes
# ==========================================

@app.route('/listing/add', methods=['GET', 'POST'])
@login_required
def add_listing():
    if g.user['role'] not in ['farmer', 'admin']:
        flash("Only registered farmers can list agricultural produce.", "warning")
        return redirect(url_for('index'))

    if request.method == 'POST':
        crop_name = request.form.get('crop_name', '').strip()
        category = request.form.get('category', 'Vegetables').strip()
        quantity = request.form.get('quantity', '').strip()
        unit = request.form.get('unit', 'kg').strip()
        price_per_unit = request.form.get('price_per_unit', '').strip()
        original_price = request.form.get('original_price', '').strip()
        harvest_date = request.form.get('harvest_date', '').strip()
        estimated_freshness_date = request.form.get('estimated_freshness_date', '').strip() or None
        village_town = request.form.get('village_town', '').strip()
        district = request.form.get('district', '').strip()
        state = request.form.get('state', 'Tamil Nadu').strip()
        pin_code = request.form.get('pin_code', '').strip()
        farmer_name = request.form.get('farmer_name', g.user['name']).strip()
        farmer_phone = request.form.get('farmer_phone', g.user['phone']).strip()
        whatsapp_number = request.form.get('whatsapp_number', farmer_phone).strip()
        description = request.form.get('description', '').strip()
        urgency_level = request.form.get('urgency_level', 'Normal').strip()
        if urgency_level not in ['Normal', 'Needs Attention', 'Urgent Sale']:
            urgency_level = 'Normal'

        errors = []
        if not crop_name:
            errors.append("Produce / Crop name is required.")
        try:
            qty_val = float(quantity)
            if qty_val <= 0:
                errors.append("Available quantity must be greater than 0.")
        except ValueError:
            errors.append("Please enter a valid numeric quantity.")

        try:
            price_val = float(price_per_unit)
            if price_val <= 0:
                errors.append("Asking price per unit must be greater than 0.")
        except ValueError:
            errors.append("Please enter a valid numeric price.")

        orig_price_val = None
        if original_price:
            try:
                orig_price_val = float(original_price)
                if orig_price_val < 0:
                    errors.append("Original price cannot be negative.")
            except ValueError:
                pass

        if not harvest_date:
            errors.append("Harvest date is required.")
        else:
            try:
                h_dt = datetime.strptime(harvest_date, '%Y-%m-%d').date()
                if h_dt > date.today() + timedelta(days=1):
                    errors.append("Harvest date cannot be in the distant future.")
            except ValueError:
                errors.append("Invalid harvest date format.")

        if estimated_freshness_date:
            try:
                datetime.strptime(estimated_freshness_date, '%Y-%m-%d')
            except ValueError:
                errors.append("Invalid estimated freshness date format.")

        if not village_town or not district:
            errors.append("Village/Town and District location are required.")
        if not pin_code or len(pin_code) < 6:
            errors.append("A valid 6-digit postal PIN code is required.")
        if not farmer_phone:
            errors.append("Farmer contact phone number is required.")

        storage_condition = request.form.get('storage_condition', 'Ambient / Room Temperature').strip()
        custom_suggested_price = request.form.get('suggested_price', '').strip()

        photo_filename = ""
        if 'photo' in request.files:
            file = request.files['photo']
            if file and file.filename != '':
                saved_filename = validate_and_save_image(file)
                if saved_filename:
                    photo_filename = saved_filename
                else:
                    errors.append("Uploaded file must be a valid image (PNG, JPG, JPEG, WEBP under 3MB).")

        if not photo_filename:
            photo_filename = resolve_crop_photo(crop_name, category)

        if errors:
            for err in errors:
                flash(err, "danger")
            return render_template('add_listing.html', form_data=request.form)

        conn = get_db()
        cursor = conn.cursor()
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        # AI Calculations: Freshness, Price & Coordinates
        lat_val, lng_val, _ = get_coordinates_for_location(village_town, district)
        freshness_res = predict_freshness(crop_name, harvest_date, qty_val, unit, storage_condition)
        freshness_score_val = freshness_res['freshness_score']
        freshness_grade_val = freshness_res['freshness_grade']

        price_res = recommend_smart_price(crop_name, qty_val, freshness_grade_val, location=district, current_price=price_val, db_conn=conn)
        suggested_price_val = float(custom_suggested_price) if custom_suggested_price else price_res['suggested_price']

        # AI Quality Grading if image present
        quality_grade_val = 'Grade A'
        quality_conf_val = 88.0
        quality_analysis_val = 'Initial fresh harvest submission'
        if photo_filename:
            img_path = os.path.join(app.config['UPLOAD_FOLDER'], photo_filename)
            grading_res = grade_produce_quality(img_path, crop_name)
            quality_grade_val = grading_res.get('quality_grade', 'Grade A')
            quality_conf_val = grading_res.get('confidence', 88.0)
            quality_analysis_val = grading_res.get('freshness_assessment', '')
            save_quality_inspection(
                g.user['id'], crop_name, photo_filename, quality_grade_val,
                quality_conf_val, grading_res.get('color_score'), grading_res.get('defect_score'),
                quality_analysis_val, json.dumps(grading_res.get('target_buyers', [])),
                source=grading_res.get('source', 'AI Visual Inspection')
            )

        cursor.execute('''
            INSERT INTO listings (
                farmer_id, crop_name, category, photo, quantity, unit, price_per_unit,
                original_price, harvest_date, estimated_freshness_date, village_town,
                district, state, pin_code, farmer_name, farmer_phone, whatsapp_number,
                description, urgency_level, status, rescued_from_waste,
                storage_condition, freshness_score, freshness_grade,
                quality_grade, quality_confidence, quality_analysis,
                suggested_price, latitude, longitude,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            g.user['id'], crop_name, category, photo_filename, qty_val, unit, price_val,
            orig_price_val, harvest_date, estimated_freshness_date, village_town,
            district, state, pin_code, farmer_name, farmer_phone, whatsapp_number,
            description, urgency_level,
            storage_condition, freshness_score_val, freshness_grade_val,
            quality_grade_val, quality_conf_val, quality_analysis_val,
            suggested_price_val, lat_val, lng_val,
            now_str, now_str
        ))
        conn.commit()
        new_listing_id = cursor.lastrowid

        # AI Smart Buyer Matching & Notifications
        new_listing_dict = {
            'id': new_listing_id,
            'crop_name': crop_name,
            'category': category,
            'quantity': qty_val,
            'unit': unit,
            'price_per_unit': price_val,
            'village_town': village_town,
            'district': district
        }
        matching_buyers = match_smart_buyers(new_listing_dict, top_n=6, db_conn=conn)
        for b in matching_buyers:
            if b.get('match_percentage', 0) >= 60:
                create_notification(
                    b['buyer_id'],
                    f"⚡ New Matching Produce ({b['match_percentage']}% Match): {crop_name}",
                    f"{qty_val} {unit} of {crop_name} listed in {district} (~{b['distance_km']} km away) at ₹{price_val}/{unit}.",
                    "alert",
                    url_for('listing_detail', listing_id=new_listing_id)
                )

        conn.close()

        # Notify Seller (In-App + Email) that their product is live for sale
        create_notification(
            g.user['id'],
            f"🌱 Product Listed for Sale: {crop_name}",
            f"Your {qty_val} {unit} of {crop_name} at ₹{price_val}/{unit} is now live in {district}. Nearby buyers have been notified!",
            "success",
            url_for('listing_detail', listing_id=new_listing_id)
        )
        try:
            email_service.send_product_listed_for_sale_email(
                farmer_email=g.user.get('email', ''),
                farmer_name=farmer_name,
                crop_name=crop_name,
                category=category,
                quantity=qty_val,
                unit=unit,
                price_per_unit=price_val,
                district=district,
                product_url=request.host_url.rstrip('/') + url_for('listing_detail', listing_id=new_listing_id),
                is_rescue=False
            )
        except Exception as se_err:
            print(f"[Sale Listing Email Notice] {se_err}")

        log_activity("Listing Added", f"Produce listed: {crop_name} ({qty_val} {unit}) at ₹{price_val}/{unit} in {district} [AI Grade: {quality_grade_val}]")
        flash(f"Success! '{crop_name}' has been listed for sale with AI Freshness ({freshness_grade_val}) and Quality ({quality_grade_val}). Confirmation sent & matching buyers alerted!", "success")
        return redirect(url_for('farmer_dashboard'))

    default_date = date.today().strftime('%Y-%m-%d')
    return render_template('add_listing.html', default_date=default_date, form_data={})

@app.route('/listing/edit/<int:listing_id>', methods=['GET', 'POST'])
@login_required
def edit_listing(listing_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    listing = cursor.fetchone()

    if not listing:
        conn.close()
        flash("Listing not found.", "danger")
        return redirect(url_for('farmer_dashboard'))

    if listing['farmer_id'] != g.user['id'] and g.user['role'] != 'admin':
        conn.close()
        flash("Unauthorized! You can only edit your own produce listings.", "danger")
        return redirect(url_for('index'))

    if request.method == 'POST':
        crop_name = request.form.get('crop_name', '').strip()
        category = request.form.get('category', 'Vegetables').strip()
        quantity = request.form.get('quantity', '').strip()
        unit = request.form.get('unit', 'kg').strip()
        price_per_unit = request.form.get('price_per_unit', '').strip()
        original_price = request.form.get('original_price', '').strip()
        harvest_date = request.form.get('harvest_date', '').strip()
        estimated_freshness_date = request.form.get('estimated_freshness_date', '').strip() or None
        village_town = request.form.get('village_town', '').strip()
        district = request.form.get('district', '').strip()
        state = request.form.get('state', 'Tamil Nadu').strip()
        pin_code = request.form.get('pin_code', '').strip()
        farmer_name = request.form.get('farmer_name', '').strip()
        farmer_phone = request.form.get('farmer_phone', '').strip()
        whatsapp_number = request.form.get('whatsapp_number', '').strip()
        description = request.form.get('description', '').strip()
        urgency_level = request.form.get('urgency_level', 'Normal').strip()
        status = request.form.get('status', 'Available').strip()

        errors = []
        if not crop_name:
            errors.append("Produce name cannot be empty.")
        try:
            qty_val = float(quantity)
            if qty_val < 0:
                errors.append("Quantity cannot be negative.")
        except ValueError:
            errors.append("Please enter a valid numeric quantity.")

        try:
            price_val = float(price_per_unit)
            if price_val <= 0:
                errors.append("Asking price must be greater than 0.")
        except ValueError:
            errors.append("Please enter a valid numeric price.")

        orig_price_val = None
        if original_price:
            try:
                orig_price_val = float(original_price)
            except ValueError:
                pass

        if status not in ['Available', 'Sold', 'Inactive']:
            errors.append("Invalid status selected.")

        photo_filename = listing['photo']
        if 'photo' in request.files:
            file = request.files['photo']
            if file and file.filename != '':
                saved_filename = validate_and_save_image(file)
                if saved_filename:
                    photo_filename = saved_filename
                else:
                    errors.append("Uploaded photo must be a valid image under 3MB.")

        if errors:
            conn.close()
            for err in errors:
                flash(err, "danger")
            return render_template('edit_listing.html', listing=listing)

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        rescued_flag = listing['rescued_from_waste']
        if status == 'Sold' and listing['status'] != 'Sold':
            rescued_flag = 1

        storage_condition = request.form.get('storage_condition', listing['storage_condition'] or 'ambient').strip()
        freshness_info = predict_freshness(crop_name, harvest_date, storage_condition)
        freshness_score = freshness_info.get('freshness_score', 80)
        freshness_grade = freshness_info.get('status', 'Moderate')

        price_rec = recommend_smart_price(crop_name, qty_val, freshness_score, asking_price=price_val, conn=conn)
        suggested_price = price_rec.get('suggested_price', price_val)

        coords = get_coordinates_for_location(village_town, district)
        lat = coords[0] if coords else listing['latitude']
        lng = coords[1] if coords else listing['longitude']

        cursor.execute('''
            UPDATE listings SET
                crop_name = ?, category = ?, photo = ?, quantity = ?, unit = ?,
                price_per_unit = ?, original_price = ?, harvest_date = ?,
                estimated_freshness_date = ?, village_town = ?, district = ?, state = ?,
                pin_code = ?, farmer_name = ?, farmer_phone = ?, whatsapp_number = ?,
                description = ?, urgency_level = ?, status = ?, rescued_from_waste = ?,
                storage_condition = ?, freshness_score = ?, freshness_grade = ?,
                suggested_price = ?, latitude = ?, longitude = ?,
                updated_at = ?
            WHERE id = ?
        ''', (
            crop_name, category, photo_filename, qty_val, unit, price_val,
            orig_price_val, harvest_date, estimated_freshness_date, village_town,
            district, state, pin_code, farmer_name, farmer_phone, whatsapp_number,
            description, urgency_level, status, rescued_flag,
            storage_condition, freshness_score, freshness_grade,
            suggested_price, lat, lng,
            now_str, listing_id
        ))
        conn.commit()
        conn.close()

        log_activity("Listing Updated", f"Listing #{listing_id} ({crop_name}) updated by {g.user['email']}")
        flash(f"Produce listing '{crop_name}' updated successfully.", "success")
        return redirect(url_for('farmer_dashboard'))

    conn.close()
    return render_template('edit_listing.html', listing=listing)

@app.route('/listing/delete/<int:listing_id>', methods=['POST'])
@login_required
def delete_listing(listing_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    listing = cursor.fetchone()

    if not listing:
        conn.close()
        flash("Listing not found.", "danger")
        return redirect(url_for('farmer_dashboard'))

    if listing['farmer_id'] != g.user['id'] and g.user['role'] != 'admin':
        conn.close()
        flash("Unauthorized to delete this listing.", "danger")
        return redirect(url_for('index'))

    crop_name = listing['crop_name']
    cursor.execute("DELETE FROM listings WHERE id = ?", (listing_id,))
    conn.commit()
    conn.close()

    log_activity("Listing Deleted", f"Listing #{listing_id} ({crop_name}) deleted by {g.user['email']}")
    flash(f"Listing '{crop_name}' was removed successfully.", "info")

    if g.user['role'] == 'admin':
        return redirect(url_for('admin_dashboard'))
    return redirect(url_for('farmer_dashboard'))

@app.route('/listing/toggle-status/<int:listing_id>', methods=['POST'])
@login_required
def toggle_listing_status(listing_id):
    """Allows farmer or admin to toggle between 'Available' and 'Sold'."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    listing = cursor.fetchone()

    if not listing:
        conn.close()
        flash("Listing not found.", "danger")
        return redirect(url_for('farmer_dashboard'))

    if listing['farmer_id'] != g.user['id'] and g.user['role'] != 'admin':
        conn.close()
        flash("Unauthorized action.", "danger")
        return redirect(url_for('index'))

    new_status = 'Sold' if listing['status'] == 'Available' else 'Available'
    rescued = 1 if new_status == 'Sold' else listing['rescued_from_waste']

    cursor.execute("""
        UPDATE listings SET status = ?, rescued_from_waste = ?, updated_at = ? 
        WHERE id = ?
    """, (new_status, rescued, datetime.now().strftime('%Y-%m-%d %H:%M:%S'), listing_id))
    conn.commit()
    conn.close()

    log_activity("Status Toggled", f"Listing #{listing_id} ({listing['crop_name']}) status marked as {new_status}")
    flash(f"Listing '{listing['crop_name']}' is now marked as {new_status}!", "success")

    if request.referrer and 'admin' in request.referrer:
        return redirect(url_for('admin_dashboard'))
    return redirect(url_for('farmer_dashboard'))

# ==========================================
# Smart Buyer Matching Route (Section 6)
# ==========================================

@app.route('/nearby-buyers')
def nearby_buyers():
    """
    Helps farmers match with active buyers across Tamil Nadu.
    Section 1: Active Procurement Requests with filters by crop, location, business type, quantity, and price.
    """
    district_filter = request.args.get('district', '').strip()
    if district_filter.lower() == 'all':
        district_filter = ''
    buyer_type_filter = request.args.get('buyer_type', '').strip()
    if buyer_type_filter.lower() == 'all':
        buyer_type_filter = ''
    category_filter = request.args.get('category', '').strip()
    search_q = request.args.get('q', '').strip()
    min_qty = request.args.get('min_qty', '').strip()
    max_qty = request.args.get('max_qty', '').strip()
    min_price = request.args.get('min_price', '').strip()
    max_price = request.args.get('max_price', '').strip()

    min_q_val, max_q_val = _parse_range_pair(min_qty, max_qty)
    min_p_val, max_p_val = _parse_range_pair(min_price, max_price)

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT r.*, u.name as registered_buyer_name, u.email as buyer_email,
               u.phone as buyer_phone_user, u.user_type as buyer_user_type
        FROM buyer_requirements r
        JOIN users u ON r.buyer_id = u.id
        WHERE r.status IN ('Active', 'Open') AND u.is_active = 1
        ORDER BY r.created_at DESC
    """)
    all_active_reqs = [dict(row) for row in cursor.fetchall()]

    # Filter everything EXCEPT buyer_type first so category pills show accurate live counts
    base_filtered = []
    q_low = search_q.lower()
    for r in all_active_reqs:
        r['canonical_business_type'] = normalize_buyer_type(r.get('business_type') or r.get('buyer_user_type'))
        if district_filter and not _district_matches(r.get('district'), district_filter) and not _district_matches(r.get('village_town'), district_filter):
            continue
        if category_filter and str(r.get('category') or '').strip().lower() != category_filter.lower():
            continue
        if q_low:
            hay = " ".join(str(r.get(k) or '') for k in ('crop_name', 'notes', 'village_town', 'district', 'buyer_name', 'registered_buyer_name', 'business_type')).lower()
            if q_low not in hay:
                continue
        qty_num = float(r.get('required_quantity') or 0)
        if min_q_val is not None and qty_num < min_q_val:
            continue
        if max_q_val is not None and qty_num > max_q_val:
            continue
        price_num = float(r.get('target_price') or 0)
        if min_p_val is not None and price_num < min_p_val:
            continue
        if max_p_val is not None and (price_num <= 0 or price_num > max_p_val):
            continue
        base_filtered.append(r)

    # Calculate canonical counts by buyer type across base_filtered (so All + pills always add up!)
    type_counts = {bt: 0 for bt in BUYER_TYPES}
    for r in base_filtered:
        canon = r['canonical_business_type']
        if canon in type_counts:
            type_counts[canon] += 1
        else:
            for bt in BUYER_TYPES:
                if match_buyer_type(r.get('business_type'), bt):
                    type_counts[bt] += 1
                    break

    total_active_count = len(base_filtered)

    if buyer_type_filter:
        buyer_requirements = [
            r for r in base_filtered
            if match_buyer_type(r.get('business_type') or r.get('buyer_user_type'), buyer_type_filter)
        ]
    else:
        buyer_requirements = base_filtered

    farmer_listings = []
    farmer_profile = None
    if g.user and g.user['role'] == 'farmer':
        cursor.execute("SELECT * FROM users WHERE id = ?", (g.user['id'],))
        farmer_profile = cursor.fetchone()
        cursor.execute("""
            SELECT id, crop_name, quantity, unit, price_per_unit, photo, harvest_date
            FROM listings WHERE farmer_id = ? AND status = 'Available'
        """, (g.user['id'],))
        farmer_listings = cursor.fetchall()

    conn.close()

    return render_template(
        'nearby_buyers.html',
        requirements=buyer_requirements,
        total_active_count=total_active_count,
        district_filter=district_filter,
        buyer_type_filter=buyer_type_filter,
        category_filter=category_filter,
        search_q=search_q,
        min_qty=min_qty,
        max_qty=max_qty,
        min_price=min_price,
        max_price=max_price,
        type_counts=type_counts,
        farmer_listings=farmer_listings,
        farmer_profile=farmer_profile
    )

# ==========================================
# AI-Based Produce Rescue Assistant (Section 7)
# ==========================================

@app.route('/ai-assistant', methods=['GET', 'POST'])
def ai_assistant():
    """Interactive page for AI-assisted shelf-life and selling strategy."""
    ai_result = None
    form_data = {}

    if request.method == 'POST':
        crop_name = request.form.get('crop_name', '').strip()
        quantity = request.form.get('quantity', '100').strip()
        unit = request.form.get('unit', 'kg').strip()
        harvest_date = request.form.get('harvest_date', '').strip()
        freshness_obs = request.form.get('freshness_obs', '').strip()
        storage_condition = request.form.get('storage_condition', 'Ambient / Room Temperature').strip()
        location = request.form.get('location', 'Tamil Nadu').strip()
        urgency = request.form.get('urgency', 'Normal').strip()

        form_data = {
            'crop_name': crop_name,
            'quantity': quantity,
            'unit': unit,
            'harvest_date': harvest_date,
            'freshness_obs': freshness_obs,
            'storage_condition': storage_condition,
            'location': location,
            'urgency': urgency
        }

        if crop_name:
            ai_result = get_ai_rescue_advice(
                crop_name, quantity, unit, harvest_date, freshness_obs,
                storage_condition, location, urgency, lang=g.lang
            )
        else:
            flash("Please enter the name of the agricultural produce.", "warning")

    # If GET with query params from farmer dashboard or listing
    prefill_crop = request.args.get('crop', '')
    prefill_qty = request.args.get('qty', '')
    if prefill_crop and not form_data:
        form_data['crop_name'] = prefill_crop
        form_data['quantity'] = prefill_qty
        form_data['location'] = g.user['location'] if g.user and g.user['location'] else 'Tamil Nadu'

    return render_template('ai_assistant.html', ai_result=ai_result, form_data=form_data)

@app.route('/api/ai-rescue-advice', methods=['POST'])
def api_ai_rescue_advice():
    """Backend JSON endpoint for AI rescue assistant."""
    data = request.get_json(silent=True) or request.form
    crop_name = data.get('crop_name', '').strip()
    quantity = data.get('quantity', '100')
    unit = data.get('unit', 'kg')
    harvest_date = data.get('harvest_date', '')
    freshness_obs = data.get('freshness_obs', '')
    storage_condition = data.get('storage_condition', 'Ambient / Room Temperature')
    location = data.get('location', 'Tamil Nadu')
    urgency = data.get('urgency', 'Normal')

    if not crop_name:
        return jsonify({'error': 'Crop name is required'}), 400

    result = get_ai_rescue_advice(
        crop_name, quantity, unit, harvest_date, freshness_obs,
        storage_condition, location, urgency, lang=g.lang
    )
    return jsonify(result)

# ==========================================
# FarmFresh AI 2.0 Feature Endpoints
# ==========================================

# 1. Freshness Prediction API
@app.route('/api/ai/freshness-predict', methods=['GET', 'POST'])
def api_freshness_predict():
    data = request.get_json(silent=True) or request.args or request.form
    crop_name = data.get('crop_name', 'Tomatoes').strip()
    harvest_date = data.get('harvest_date')
    quantity = float(data.get('quantity') or 100)
    unit = data.get('unit', 'kg')
    storage_condition = data.get('storage_condition', 'Ambient / Room Temperature')
    
    result = predict_freshness(crop_name, harvest_date, quantity, unit, storage_condition)
    return jsonify(result)

# 2. Smart Price Recommendation API
@app.route('/api/ai/price-recommend', methods=['GET', 'POST'])
def api_price_recommend():
    data = request.get_json(silent=True) or request.args or request.form
    crop_name = data.get('crop_name', 'Tomatoes').strip()
    quantity = float(data.get('quantity') or 100)
    freshness_grade = data.get('freshness_grade', 'Fresh')
    location = data.get('location') or data.get('district')
    current_price = data.get('current_price')
    
    conn = get_db()
    result = recommend_smart_price(crop_name, quantity, freshness_grade, location, current_price, db_conn=conn)
    conn.close()
    return jsonify(result)

# 3. Smart Buyer Matching API
@app.route('/api/ai/match-buyers/<int:listing_id>', methods=['GET'])
def api_match_buyers(listing_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    listing = cursor.fetchone()
    if not listing:
        conn.close()
        return jsonify({'error': 'Listing not found'}), 404
        
    matches = match_smart_buyers(dict(listing), top_n=6, db_conn=conn)
    conn.close()
    return jsonify({'listing_id': listing_id, 'matches': matches})

# 4. Send Produce Alert to Buyer
@app.route('/api/ai/notify-buyer', methods=['POST'])
@login_required
def api_notify_buyer():
    data = request.get_json(silent=True) or request.form
    listing_id = data.get('listing_id')
    buyer_id = data.get('buyer_id')
    
    if not listing_id or not buyer_id:
        return jsonify({'error': 'Listing and buyer IDs are required'}), 400
        
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    listing = cursor.fetchone()
    if not listing:
        conn.close()
        return jsonify({'error': 'Listing not found'}), 404
        
    farmer_name = g.user['name'] if g.user else listing['farmer_name']
    create_notification(
        int(buyer_id),
        f"⚡ Direct Produce Alert from Farmer {farmer_name}",
        f"{listing['quantity']} {listing['unit']} of {listing['crop_name']} in {listing['district']} available at ₹{listing['price_per_unit']}/{listing['unit']}.",
        "alert",
        url_for('listing_detail', listing_id=listing['id'])
    )
    conn.close()
    return jsonify({'success': True, 'message': 'Notification sent to buyer successfully'})

# 5. Multilingual AI Voice Assistant Page & API
@app.route('/voice-assistant')
def voice_assistant():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT crop_name, unit, price_per_unit, district FROM listings 
        WHERE status = 'Available' ORDER BY created_at DESC LIMIT 6
    """)
    recent_produce = cursor.fetchall()
    conn.close()
    return render_template('voice_assistant.html', recent_produce=recent_produce)

@app.route('/api/ai/voice-command', methods=['POST'])
def api_voice_command():
    data = request.get_json(silent=True) or request.form
    speech_text = data.get('speech_text', '').strip()
    lang = data.get('lang', session.get('lang', 'ta'))
    
    user_context = None
    if g.user:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM enquiries e JOIN listings l ON e.listing_id = l.id WHERE l.farmer_id = ? AND e.status = 'Pending'", (g.user['id'],))
        pending_cnt = cursor.fetchone()[0]
        conn.close()
        user_context = {
            'id': g.user['id'],
            'name': g.user['name'],
            'role': g.user['role'],
            'pending_orders_count': pending_cnt
        }
    
    conn = get_db()
    res = parse_voice_command(speech_text, lang=lang, user_context=user_context, db_conn=conn)
    conn.close()
    return jsonify(res)

# 6. AI Produce Quality Grading Page & API
@app.route('/quality-grading', methods=['GET', 'POST'])
def quality_grading():
    grading_result = None
    crop_name = request.form.get('crop_name', '').strip() if request.method == 'POST' else ''
    
    if request.method == 'POST' and 'photo' in request.files:
        file = request.files['photo']
        if file and file.filename != '':
            saved_name = validate_and_save_image(file)
            if saved_name:
                img_path = os.path.join(app.config['UPLOAD_FOLDER'], saved_name)
                grading_result = grade_produce_quality(img_path, crop_name or 'Produce')
                grading_result['photo_filename'] = saved_name
                
                # Persist inspection if user is logged in
                if g.user and g.user['role'] == 'farmer':
                    save_quality_inspection(
                        g.user['id'], crop_name or 'Produce', saved_name,
                        grading_result['quality_grade'], grading_result['confidence'],
                        grading_result.get('color_score'), grading_result.get('defect_score'),
                        grading_result.get('freshness_assessment'),
                        json.dumps(grading_result.get('target_buyers', [])),
                        source=grading_result.get('source', 'AI Visual Inspection')
                    )
            else:
                flash("Please upload a valid image file (PNG, JPG, WEBP).", "danger")

    recent_inspections = []
    if g.user and g.user['role'] == 'farmer':
        recent_inspections = get_farmer_quality_inspections(g.user['id'], limit=6)

    return render_template('quality_grading.html', grading_result=grading_result,
                           crop_name=crop_name, recent_inspections=recent_inspections)

@app.route('/api/ai/grade-produce', methods=['POST'])
def api_grade_produce():
    saved_name = None
    if 'photo' in request.files:
        file = request.files['photo']
        crop_name = request.form.get('crop_name', 'Produce').strip() or 'Produce'
        saved_name = validate_and_save_image(file)
    else:
        data = request.get_json(silent=True) or {}
        crop_name = (data.get('crop_name') or 'Produce').strip() or 'Produce'
        image_base64 = data.get('image_base64') or data.get('photo_base64')
        if not image_base64:
            return jsonify({'error': 'Photo file or image_base64 is required'}), 400
        saved_name = save_base64_image(image_base64, prefix='grade')

    if not saved_name:
        return jsonify({'error': 'Invalid image format or file too large (max 3MB)'}), 400

    img_path = os.path.join(app.config['UPLOAD_FOLDER'], saved_name)
    grading = grade_produce_quality(img_path, crop_name)
    grading['photo_filename'] = saved_name
    grading['photo_url'] = f"{_mobile_base_url()}/static/uploads/{saved_name}"

    if g.user and g.user['role'] == 'farmer':
        try:
            save_quality_inspection(
                g.user['id'], crop_name, saved_name,
                grading['quality_grade'], grading['confidence'],
                grading.get('color_score'), grading.get('defect_score'),
                grading.get('freshness_assessment'),
                json.dumps(grading.get('target_buyers', [])),
                source=grading.get('source', 'AI Visual Inspection')
            )
        except Exception:
            pass
    return jsonify(grading)

# 7. AI Demand Prediction Page & API
@app.route('/demand-prediction')
def demand_prediction():
    conn = get_db()
    demand_data = predict_market_demand(conn)
    conn.close()
    return render_template('demand_prediction.html', demand=demand_data)

@app.route('/api/ai/demand-prediction')
def api_demand_prediction():
    conn = get_db()
    demand_data = predict_market_demand(conn)
    conn.close()
    return jsonify(demand_data)

# 8. Smart Delivery Tracking & Map Page (Section 9: 11-Stage Workflow Timeline)
@app.route('/order/track/<int:order_id>')
@login_required
def track_order(order_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.crop_name, l.quantity as stock_qty, l.unit, l.price_per_unit,
               l.village_town as farm_village, l.district as farm_district,
               l.farmer_name, l.farmer_phone, l.whatsapp_number, l.photo as crop_photo,
               l.farmer_id,
               fo.offer_code, fo.counter_price, fo.counter_quantity, fo.harvest_date as offer_harvest_date,
               fo.quality_description as offer_quality_desc, fo.notes as offer_notes
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        LEFT JOIN farmer_offers fo ON e.offer_id = fo.id
        WHERE e.id = ?
    """, (order_id,))
    order = cursor.fetchone()
    
    if not order:
        conn.close()
        flash("Order not found.", "danger")
        return redirect(url_for('index'))

    order = dict(order)
    is_farmer = (order['farmer_id'] == g.user['id'])
    is_buyer = (order['buyer_id'] == g.user['id'] or order['buyer_email'] == g.user['email'])
    is_admin = (g.user['role'] == 'admin')
    if not (is_farmer or is_buyer or is_admin):
        conn.close()
        flash("Unauthorized to view this order tracking.", "danger")
        return redirect(url_for('index'))

    # Calculate coordinates
    if not order.get('handover_otp') or not order.get('handover_qr_token'):
        import random as _rnd
        new_otp = order.get('handover_otp') or f"{_rnd.randint(100000, 999999)}"
        new_qr = order.get('handover_qr_token') or str(uuid.uuid4())
        cursor.execute("UPDATE enquiries SET handover_otp = ?, handover_qr_token = ? WHERE id = ?", (new_otp, new_qr, order_id))
        conn.commit()
        order['handover_otp'] = new_otp
        order['handover_qr_token'] = new_qr

    f_lat, f_lng, f_hub = get_coordinates_for_location(order['farm_village'], order['farm_district'])
    b_district = order['farm_district']
    cursor.execute("SELECT location FROM users WHERE id = ?", (order['buyer_id'],))
    b_user = cursor.fetchone()
    if b_user and b_user['location']:
        b_district = b_user['location']
    b_lat, b_lng, b_hub = get_coordinates_for_location(b_district)

    distance_info = calculate_haversine_distance(f_lat, f_lng, b_lat, b_lng)
    timeline = get_order_timeline(order_id)
    payment = get_payment_by_order_id(order_id)
    stage_timeline = build_11_stage_timeline(order, timeline)
    conn.close()

    return render_template(
        'order_tracking.html',
        order=order,
        f_lat=f_lat, f_lng=f_lng, f_hub=f_hub,
        b_lat=b_lat, b_lng=b_lng, b_hub=b_hub,
        distance_info=distance_info,
        timeline=timeline,
        stage_timeline=stage_timeline,
        payment=payment,
        is_farmer=is_farmer,
        is_buyer=is_buyer,
        is_admin=is_admin
    )

@app.route('/api/order/timeline/<int:order_id>')
def api_order_timeline(order_id):
    timeline = get_order_timeline(order_id)
    return jsonify({'order_id': order_id, 'timeline': timeline, 'success': True})

@app.route('/api/order/update-location/<int:order_id>', methods=['POST'])
@login_required
def api_order_update_location(order_id):
    data = request.get_json(silent=True) or request.form
    lat = data.get('lat')
    lng = data.get('lng')
    status = data.get('status')
    note = data.get('note')
    
    success, msg = update_order_lifecycle(
        order_id, status or 'Shipped',
        note=note or 'Delivery vehicle location updated',
        delivery_lat=lat, delivery_lng=lng
    )
    return jsonify({'success': success, 'message': msg})

# 9. Contextual Floating AI Chatbot API
@app.route('/api/ai/chatbot', methods=['POST'])
def api_chatbot():
    data = request.get_json(silent=True) or request.form
    message = data.get('message', '').strip()
    lang = data.get('lang', session.get('lang', 'en'))
    session_id = session.get('_id', 'guest_session')
    
    user_context = None
    if g.user:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM listings WHERE farmer_id = ? AND status = 'Available'", (g.user['id'],))
        active_listings = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM enquiries e JOIN listings l ON e.listing_id = l.id WHERE l.farmer_id = ? AND e.status = 'Pending'", (g.user['id'],))
        pending_orders = cursor.fetchone()[0]
        conn.close()
        user_context = {
            'id': g.user['id'],
            'name': g.user['name'],
            'role': g.user['role'],
            'active_listings_count': active_listings,
            'pending_orders_count': pending_orders
        }
        
    chat_res = chat_with_farmfresh_ai(message, user_context=user_context, lang=lang)
    log_ai_chat(g.user['id'] if g.user else None, session_id, message, chat_res['reply'], lang)
    return jsonify(chat_res)

# 10. Favorite Farmer Toggle API
@app.route('/api/buyer/favorite-farmer/<int:farmer_id>', methods=['POST'])
@login_required
def api_favorite_farmer(farmer_id):
    if g.user['role'] not in ['buyer', 'admin']:
        return jsonify({'error': 'Only registered buyers can save favorite farmers'}), 403
    res = toggle_favorite_farmer(g.user['id'], farmer_id)
    return jsonify(res)

# 11. Download Sales & Profit Analytics CSV
@app.route('/analytics/export-csv')
def export_analytics_csv():
    conn = get_db()
    cursor = conn.cursor()
    is_farmer = bool(g.user and g.user['role'] == 'farmer')
    
    if is_farmer:
        cursor.execute("""
            SELECT e.id, e.created_at, l.crop_name, e.buyer_name, e.buyer_phone,
                   e.requested_quantity, l.unit, e.offered_price, e.total_price, e.status
            FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            WHERE l.farmer_id = ?
            ORDER BY e.created_at DESC
        """, (g.user['id'],))
    else:
        cursor.execute("""
            SELECT e.id, e.created_at, l.crop_name, e.buyer_name, e.buyer_phone,
                   e.requested_quantity, l.unit, e.offered_price, e.total_price, e.status
            FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            ORDER BY e.created_at DESC
        """)
    orders = cursor.fetchall()
    conn.close()

    import io
    import csv
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Order ID', 'Date', 'Crop Name', 'Buyer Name', 'Buyer Phone', 'Quantity', 'Unit', 'Price per Unit (Rs)', 'Total Price (Rs)', 'Status'])
    for o in orders:
        writer.writerow([o['id'], o['created_at'], o['crop_name'], o['buyer_name'], o['buyer_phone'], o['requested_quantity'], o['unit'], o['offered_price'], o['total_price'], o['status']])

    response = make_response(output.getvalue())
    response.headers['Content-Disposition'] = f'attachment; filename=farmfresh_sales_report_{datetime.now().strftime("%Y%m%d")}.csv'
    response.headers['Content-Type'] = 'text/csv; charset=utf-8'
    return response

# ==========================================
# Buyer Orders / Enquiries Workflow (Section 10 & 11)
# ==========================================

@app.route('/order/submit', methods=['POST'])
@app.route('/enquiry/submit', methods=['POST'], endpoint='submit_enquiry')
def submit_order():
    """
    Submits a purchase request from a buyer with requested quantity,
    offered rate, and delivery preference.
    Validates available stock and calculates totals on backend.
    """
    listing_id = request.form.get('listing_id')
    buyer_name = request.form.get('buyer_name', '').strip()
    buyer_phone = request.form.get('buyer_phone', '').strip()
    buyer_email = request.form.get('buyer_email', '').strip().lower()
    offered_price = request.form.get('offered_price', '').strip()
    requested_quantity = request.form.get('requested_quantity', '').strip()
    delivery_preference = request.form.get('delivery_preference', 'Direct Pickup / Collection').strip()
    message = request.form.get('message', '').strip()

    buyer_id = g.user['id'] if g.user else None
    if g.user:
        buyer_name = buyer_name or g.user['name']
        buyer_email = buyer_email or g.user['email']
        buyer_phone = buyer_phone or g.user['phone']

    errors = []
    if not listing_id:
        errors.append("Invalid produce listing reference.")
    if not buyer_name:
        errors.append("Your name is required.")
    if not buyer_phone or len(buyer_phone) < 10:
        errors.append("A valid 10-digit contact phone number is required.")
    if not buyer_email or '@' not in buyer_email:
        errors.append("A valid email address is required.")

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    listing = cursor.fetchone()

    if not listing:
        conn.close()
        flash("Listing not found.", "danger")
        return redirect(url_for('browse_listings'))

    if listing['status'] != 'Available':
        conn.close()
        flash("Sorry, this produce listing is no longer available.", "warning")
        return redirect(url_for('listing_detail', listing_id=listing_id))

    req_qty_val = 0.0
    try:
        req_qty_val = float(requested_quantity)
        if req_qty_val <= 0:
            errors.append("Requested quantity must be greater than zero.")
        elif req_qty_val > listing['quantity']:
            errors.append(f"Requested quantity ({req_qty_val} {listing['unit']}) exceeds available stock ({listing['quantity']} {listing['unit']}).")
    except (ValueError, TypeError):
        errors.append("Please specify a valid numeric requested quantity.")

    offered_price_val = listing['price_per_unit']
    if offered_price:
        try:
            p_val = float(offered_price)
            if p_val > 0:
                offered_price_val = p_val
            else:
                errors.append("Offered price must be positive.")
        except ValueError:
            pass

    if errors:
        conn.close()
        for err in errors:
            flash(err, "danger")
        return redirect(url_for('listing_detail', listing_id=listing_id))

    # Calculate total on backend
    total_price = req_qty_val * offered_price_val

    # Find or associate buyer_id
    if not buyer_id:
        cursor.execute("SELECT id FROM users WHERE LOWER(email) = ?", (buyer_email.lower(),))
        existing_user = cursor.fetchone()
        if existing_user:
            buyer_id = existing_user['id']
        else:
            cursor.execute("SELECT id FROM users WHERE role = 'buyer' AND is_active = 1 LIMIT 1")
            first_buyer = cursor.fetchone()
            buyer_id = first_buyer['id'] if first_buyer else None

    cursor.execute('''
        INSERT INTO enquiries (
            listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
            offered_price, requested_quantity, delivery_preference, total_price,
            message, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    ''', (
        listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
        offered_price_val, req_qty_val, delivery_preference, total_price, message
    ))
    order_id = cursor.lastrowid
    conn.commit()

    # Create notification for farmer
    create_notification(
        listing['farmer_id'],
        f"New Purchase Request: {req_qty_val} {listing['unit']} of {listing['crop_name']}",
        f"Buyer {buyer_name} ({buyer_phone}) sent a request at ₹{offered_price_val}/{listing['unit']}.",
        "order",
        url_for('farmer_dashboard')
    )

    conn.close()

    log_activity("Purchase Request Sent", f"Order #{order_id} placed for {req_qty_val} {listing['unit']} {listing['crop_name']} by {buyer_name}", buyer_email)

    flash(f"Purchase request submitted successfully to farmer {listing['farmer_name']}! You can track this in your dashboard.", "success")
    if g.user and g.user['role'] == 'buyer':
        return redirect(url_for('buyer_dashboard'))
    return redirect(url_for('listing_detail', listing_id=listing_id))

@app.route('/order/update-status/<int:order_id>', methods=['POST'])
@app.route('/enquiry/update-status/<int:order_id>', methods=['POST'])
@app.route('/enquiry/update-status-compat/<int:enquiry_id>', methods=['POST'], endpoint='update_enquiry_status')
@login_required
def update_order_status(order_id=None, enquiry_id=None):
    """
    Validates status transitions:
    - Farmer: Pending -> Accepted / Rejected -> Ready for Collection -> Completed
    - Concurrency & Inventory: when Completed, deducts quantity from listing.
      If remaining quantity reaches 0, listing status becomes 'Sold'.
    """
    actual_order_id = order_id if order_id is not None else enquiry_id
    data = request.get_json(silent=True) or request.form
    new_status = data.get('status', '').strip()
    status_note = data.get('note', '').strip()
    valid_statuses = [
        # Official 9 Lifecycle Statuses (Section 4):
        'Order Placed', 'Order Accepted', 'Order Rejected', 'Processing',
        'Packed', 'Ready for Pickup', 'Out for Delivery', 'Delivered', 'Cancelled',
        # Backward-compatibility aliases:
        'Pending', 'Accepted', 'Rejected', 'Declined', 'Ready for Collection',
        'Shipped', 'Completed'
    ]
    
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'

    if new_status not in valid_statuses:
        if is_json:
            return jsonify({'error': 'Invalid order status transition'}), 400
        flash("Invalid order status transition.", "danger")
        return redirect(request.referrer or url_for('farmer_dashboard'))

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT e.*, l.farmer_id, l.crop_name, l.quantity as current_stock, l.unit, l.farmer_name
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (actual_order_id,))
    order = cursor.fetchone()

    if not order:
        conn.close()
        if is_json:
            return jsonify({'error': 'Order record not found'}), 404
        flash("Order record not found.", "danger")
        return redirect(url_for('farmer_dashboard'))

    is_farmer = (order['farmer_id'] == g.user['id'])
    is_buyer = (order['buyer_id'] == g.user['id'] or order['buyer_email'] == g.user['email'])
    is_admin = (g.user['role'] == 'admin')

    if not (is_farmer or is_buyer or is_admin):
        conn.close()
        if is_json:
            return jsonify({'error': 'Unauthorized action on this order'}), 403
        flash("Unauthorized action on this order.", "danger")
        return redirect(url_for('index'))

    # Only buyer, farmer or admin can Cancel
    if new_status == 'Cancelled' and not (is_buyer or is_admin or is_farmer):
        conn.close()
        if is_json:
            return jsonify({'error': 'Only buyer or farmer can cancel this request'}), 403
        flash("Only the buyer or admin can cancel this request.", "danger")
        return redirect(request.referrer or url_for('index'))

    # Handle completion & delivery inventory updates
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    
    if new_status in ['Completed', 'Delivered'] and order['status'] not in ['Completed', 'Delivered']:
        # Deduct ordered quantity from listing
        req_qty = float(order['requested_quantity'] or 0.0)
        curr_stock = float(order['current_stock'] or 0.0)
        new_qty = max(0.0, curr_stock - req_qty)
        new_listing_status = 'Sold' if new_qty <= 0 else 'Available'
        
        cursor.execute("""
            UPDATE listings SET quantity = ?, status = ?, rescued_from_waste = 1, updated_at = ?
            WHERE id = ?
        """, (new_qty, new_listing_status, now_str, order['listing_id']))

        # Low stock notification to farmer (Section 3)
        if new_qty > 0 and (new_qty <= 50.0 or (curr_stock > 0 and (new_qty / curr_stock) <= 0.20)):
            create_notification(
                order['farmer_id'],
                f"⚠️ Low Stock Alert: {order['crop_name']}",
                f"Remaining stock for {order['crop_name']} is down to {new_qty:.0f} {order['unit']}.",
                "alert",
                url_for('farmer_dashboard')
            )
        elif new_qty <= 0:
            create_notification(
                order['farmer_id'],
                f"🎉 Produce Sold Out: {order['crop_name']}",
                f"All {order['crop_name']} stock has been successfully cleared and marked Sold.",
                "info",
                url_for('farmer_dashboard')
            )

    conn.commit()
    conn.close()

    # Append to status timeline and update status in database
    update_order_lifecycle(actual_order_id, new_status, note=status_note or f"Order marked as {new_status}")

    # Send Notification to counterpart
    target_user_id = order['buyer_id'] if is_farmer else order['farmer_id']
    if new_status in ['Order Accepted', 'Accepted']:
        notif_title = f"✅ Order #{actual_order_id} Accepted"
        status_msg = f"Farmer {order['farmer_name']} confirmed your order for {order['crop_name']} ({order['requested_quantity']} {order['unit']})."
    elif new_status in ['Order Rejected', 'Rejected', 'Declined']:
        notif_title = f"❌ Order #{actual_order_id} Declined"
        status_msg = f"Farmer was unable to accept order #{actual_order_id} for {order['crop_name']}."
    elif new_status in ['Processing', 'Packed', 'Ready for Pickup', 'Ready for Collection']:
        notif_title = f"📦 Order #{actual_order_id} Packed & Ready"
        status_msg = f"Your order #{actual_order_id} ({order['crop_name']}) has been crated and is ready for pickup/dispatch."
    elif new_status in ['Out for Delivery', 'Shipped']:
        notif_title = f"🚚 Order #{actual_order_id} Out for Delivery"
        status_msg = f"Your produce #{actual_order_id} is in transit! Follow the delivery route live."
    elif new_status in ['Delivered', 'Completed']:
        notif_title = f"🌱 Order #{actual_order_id} Delivered & Rescued"
        status_msg = f"Order #{actual_order_id} ({order['crop_name']}) has been delivered and recorded in platform waste prevention stats."
    elif new_status == 'Cancelled':
        notif_title = f"🚫 Order #{actual_order_id} Cancelled"
        status_msg = f"Order #{actual_order_id} for {order['crop_name']} has been cancelled."
    else:
        notif_title = f"Order #{actual_order_id} Update: {new_status}"
        status_msg = f"Order #{actual_order_id} for {order['crop_name']} is now: {new_status}."

    create_notification(
        target_user_id,
        notif_title,
        status_msg,
        "status_change",
        url_for('buyer_dashboard') if is_farmer else url_for('farmer_dashboard')
    )

    log_activity("Order Status Updated", f"Order #{actual_order_id} ({order['crop_name']}) status changed to {new_status} by {g.user['email']}")

    if is_json:
        return jsonify({
            'success': True,
            'order_id': actual_order_id,
            'new_status': new_status,
            'message': f"Order #{actual_order_id} marked as '{new_status}'."
        })

    flash(f"Order #{actual_order_id} marked as '{new_status}'.", "info")

    if is_buyer and not is_admin:
        return redirect(url_for('buyer_dashboard'))
    return redirect(url_for('farmer_dashboard'))

@app.route('/order/cancel/<int:order_id>', methods=['POST'])
@app.route('/enquiry/cancel/<int:order_id>', methods=['POST'], endpoint='cancel_enquiry')
@login_required
def cancel_order(order_id):
    """Convenience endpoint for buyers to cancel their pending orders."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.farmer_id, l.crop_name 
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (order_id,))
    order = cursor.fetchone()

    if not order:
        conn.close()
        flash("Order not found.", "danger")
        return redirect(url_for('buyer_dashboard'))

    if order['buyer_id'] != g.user['id'] and order['buyer_email'] != g.user['email'] and g.user['role'] != 'admin':
        conn.close()
        flash("Unauthorized action.", "danger")
        return redirect(url_for('buyer_dashboard'))

    if order['status'] not in ['Pending']:
        conn.close()
        flash("Only pending orders can be cancelled.", "warning")
        return redirect(url_for('buyer_dashboard'))

    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute("UPDATE enquiries SET status = 'Cancelled', updated_at = ? WHERE id = ?", (now_str, order_id))
    conn.commit()

    # Notify farmer of cancellation
    create_notification(order['farmer_id'], "Order Cancelled", f"Buyer cancelled purchase request #{order_id} for {order['crop_name']}.", "status_change", url_for('farmer_dashboard'))
    conn.close()

    flash(f"Order #{order_id} for '{order['crop_name']}' has been cancelled.", "info")
    return redirect(url_for('buyer_dashboard'))

# ==========================================
# Buyer Procurement Requirements Posting
# ==========================================

@app.route('/buyer/requirement/add', methods=['POST'])
@login_required
def add_buyer_requirement():
    if g.user['role'] not in ['buyer', 'admin']:
        flash("Only registered buyers can post procurement requirements.", "warning")
        return redirect(url_for('index'))

    user_keys = g.user.keys()
    default_btype = g.user['user_type'] if 'user_type' in user_keys and g.user['user_type'] else 'Supermarkets'
    default_loc = g.user['location'] if 'location' in user_keys and g.user['location'] else ''

    crop_name = request.form.get('crop_name', '').strip()
    category = request.form.get('category', 'Vegetables').strip()
    business_type = request.form.get('business_type', default_btype).strip()
    required_quantity = request.form.get('required_quantity', '').strip()
    unit = request.form.get('unit', 'kg').strip()
    target_price = request.form.get('target_price', '').strip()
    village_town = request.form.get('village_town', default_loc).strip()
    district = request.form.get('district', '').strip()
    contact_phone = request.form.get('contact_phone', g.user['phone']).strip()
    notes = request.form.get('notes', '').strip()

    if not crop_name or not required_quantity or not district:
        flash("Please provide crop name, required quantity, and district.", "danger")
        return redirect(url_for('buyer_dashboard'))

    try:
        qty_val = float(required_quantity)
        if qty_val <= 0:
            flash("Required quantity must be positive.", "danger")
            return redirect(url_for('buyer_dashboard'))
    except ValueError:
        flash("Please enter a valid numeric quantity.", "danger")
        return redirect(url_for('buyer_dashboard'))

    target_price_val = None
    if target_price:
        try:
            target_price_val = float(target_price)
        except ValueError:
            pass

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO buyer_requirements (
            buyer_id, buyer_name, business_type, crop_name, category,
            required_quantity, unit, target_price, village_town, district,
            state, contact_phone, notes, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Tamil Nadu', ?, ?, 'Active')
    ''', (
        g.user['id'], g.user['name'], business_type, crop_name, category,
        qty_val, unit, target_price_val, village_town, district, contact_phone, notes
    ))
    conn.commit()
    conn.close()

    log_activity("Buyer Requirement Posted", f"Requirement posted for {qty_val} {unit} of {crop_name} in {district} by {g.user['email']}")
    flash(f"Your buying requirement for '{crop_name}' has been posted! Farmers nearby can view and contact you.", "success")
    return redirect(url_for('buyer_dashboard'))

@app.route('/buyer/requirement/delete/<int:req_id>', methods=['POST'])
@login_required
def delete_buyer_requirement(req_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM buyer_requirements WHERE id = ?", (req_id,))
    req_item = cursor.fetchone()

    if not req_item:
        conn.close()
        flash("Requirement not found.", "danger")
        return redirect(url_for('buyer_dashboard'))

    if req_item['buyer_id'] != g.user['id'] and g.user['role'] != 'admin':
        conn.close()
        flash("Unauthorized action.", "danger")
        return redirect(url_for('buyer_dashboard'))

    cursor.execute("DELETE FROM buyer_requirements WHERE id = ?", (req_id,))
    conn.commit()
    conn.close()

    flash("Buying requirement removed.", "info")
    return redirect(url_for('buyer_dashboard'))

# ==========================================
# Farmer to Buyer Order Management Workflow (Sections 1-13)
# ==========================================

@app.route('/farmer/offer/submit', methods=['POST'])
@app.route('/api/offers/submit', methods=['POST'])
@login_required
@farmer_required
def submit_farmer_offer():
    """
    Farmer sends an offer for a buyer's procurement requirement or direct buyer offer.
    Supports file upload for crop photos.
    """
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'
    data = request.get_json(silent=True) if request.is_json else request.form

    buyer_id = data.get('buyer_id')
    requirement_id = data.get('requirement_id')
    crop_name = (data.get('crop_name') or '').strip()
    quantity = data.get('quantity')
    price_per_kg = data.get('price_per_kg')
    harvest_date = (data.get('harvest_date') or '').strip()
    quality_description = (data.get('quality_description') or '').strip()
    delivery_preference = (data.get('delivery_preference') or 'Farmer Pickup').strip()
    notes = (data.get('notes') or '').strip()
    listing_id = data.get('listing_id')

    errors = []
    if not buyer_id:
        errors.append("Buyer is required.")
    if not crop_name:
        errors.append("Crop / Product name is required.")
    try:
        qty_val = float(quantity)
        if qty_val <= 0:
            errors.append("Quantity must be greater than 0 kg.")
    except (ValueError, TypeError):
        errors.append("Please enter a valid numeric quantity.")

    try:
        price_val = float(price_per_kg)
        if price_val <= 0:
            errors.append("Price per kg must be greater than 0.")
    except (ValueError, TypeError):
        errors.append("Please enter a valid numeric price.")

    if not harvest_date:
        harvest_date = datetime.now().strftime('%Y-%m-%d')

    photo_filename = None
    if 'photo' in request.files:
        file = request.files['photo']
        if file and file.filename != '':
            photo_filename = validate_and_save_image(file)

    if errors:
        if is_json:
            return jsonify({'success': False, 'errors': errors, 'message': errors[0]}), 400
        for err in errors:
            flash(err, 'danger')
        return redirect(request.referrer or url_for('nearby_buyers'))

    success, res = create_farmer_offer(
        farmer_id=g.user['id'],
        buyer_id=int(buyer_id),
        crop_name=crop_name,
        quantity=qty_val,
        price_per_kg=price_val,
        harvest_date=harvest_date,
        quality_description=quality_description,
        photo=photo_filename,
        delivery_preference=delivery_preference,
        notes=notes,
        requirement_id=int(requirement_id) if requirement_id else None,
        listing_id=int(listing_id) if listing_id else None
    )

    if not success:
        if is_json:
            return jsonify({'success': False, 'message': res}), 400
        flash(f"Error submitting offer: {res}", "danger")
        return redirect(request.referrer or url_for('nearby_buyers'))

    if is_json:
        return jsonify({
            'success': True,
            'message': f"Offer #{res['offer_code']} submitted successfully! The buyer has been notified.",
            'offer': res
        }), 201

    flash(f"🎉 Your offer (#{res['offer_code']}) for {qty_val} kg of {crop_name} was submitted! The buyer has been notified.", "success")
    return redirect(url_for('farmer_dashboard') + '#offersSection')

@app.route('/api/offers/respond', methods=['POST'])
@app.route('/buyer/offer/respond/<int:offer_id>', methods=['POST'])
@login_required
@buyer_required
def respond_buyer_offer(offer_id=None):
    """
    Buyer reviews and acts on a farmer offer:
    - accept: confirms order, generates unique ORD-2026-XXXX and handover OTP
    - reject: records rejection reason
    - counter: records counter price and quantity
    """
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'
    data = request.get_json(silent=True) if request.is_json else request.form

    target_offer_id = offer_id or data.get('offer_id')
    if not target_offer_id:
        if is_json:
            return jsonify({'success': False, 'message': 'Offer ID required'}), 400
        flash("Offer ID required", "danger")
        return redirect(url_for('buyer_dashboard'))

    target_offer_id = int(target_offer_id)
    action = (data.get('action') or '').strip().lower()

    if action == 'accept':
        ok, msg, order_id = accept_farmer_offer(target_offer_id, g.user['id'])
        if not ok:
            if is_json:
                return jsonify({'success': False, 'message': msg}), 400
            flash(f"Could not accept offer: {msg}", "danger")
            return redirect(url_for('buyer_dashboard') + '#offersSection')
        if is_json:
            return jsonify({'success': True, 'message': msg, 'order_id': order_id})
        flash(f"🎉 Offer accepted! Order #{order_id} created successfully.", "success")
        return redirect(url_for('track_order', order_id=order_id))

    elif action == 'reject':
        reason = (data.get('reason') or data.get('rejection_reason') or '').strip()
        ok, msg = reject_farmer_offer(target_offer_id, g.user['id'], reason)
        if not ok:
            if is_json:
                return jsonify({'success': False, 'message': msg}), 400
            flash(f"Could not reject offer: {msg}", "danger")
            return redirect(url_for('buyer_dashboard') + '#offersSection')
        if is_json:
            return jsonify({'success': True, 'message': "Offer rejected."})
        flash("Offer rejected.", "info")
        return redirect(url_for('buyer_dashboard') + '#offersSection')

    elif action == 'counter':
        c_price = data.get('counter_price')
        c_qty = data.get('counter_quantity')
        c_notes = (data.get('counter_notes') or '').strip()
        try:
            c_price_val = float(c_price)
            c_qty_val = float(c_qty)
            if c_price_val <= 0 or c_qty_val <= 0:
                raise ValueError()
        except (ValueError, TypeError):
            if is_json:
                return jsonify({'success': False, 'message': 'Valid positive counter price and quantity required'}), 400
            flash("Valid positive counter price and quantity required.", "danger")
            return redirect(url_for('buyer_dashboard') + '#offersSection')

        ok, msg = counter_farmer_offer(target_offer_id, g.user['id'], c_price_val, c_qty_val, c_notes)
        if not ok:
            if is_json:
                return jsonify({'success': False, 'message': msg}), 400
            flash(f"Could not submit counter offer: {msg}", "danger")
            return redirect(url_for('buyer_dashboard') + '#offersSection')
        if is_json:
            return jsonify({'success': True, 'message': "Counter offer sent to farmer."})
        flash("Counter offer sent to farmer.", "success")
        return redirect(url_for('buyer_dashboard') + '#offersSection')

    else:
        if is_json:
            return jsonify({'success': False, 'message': 'Invalid action. Choose accept, reject, or counter'}), 400
        flash("Invalid action.", "danger")
        return redirect(url_for('buyer_dashboard') + '#offersSection')

@app.route('/farmer/offer/counter-respond/<int:offer_id>', methods=['POST'])
@login_required
@farmer_required
def farmer_respond_counter(offer_id):
    """Farmer accepts or declines buyer's counter offer."""
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'
    data = request.get_json(silent=True) if request.is_json else request.form
    action = (data.get('action') or 'accept').strip().lower()

    ok, msg, order_id = farmer_respond_counter_offer(offer_id, g.user['id'], action)
    if not ok:
        if is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(f"Action failed: {msg}", "danger")
        return redirect(url_for('farmer_dashboard') + '#offersSection')

    if action == 'accept':
        if is_json:
            return jsonify({'success': True, 'message': msg, 'order_id': order_id})
        flash(f"🎉 Counter offer accepted! Order #{order_id} is confirmed.", "success")
        return redirect(url_for('track_order', order_id=order_id))
    else:
        if is_json:
            return jsonify({'success': True, 'message': msg})
        flash("Counter offer declined.", "info")
        return redirect(url_for('farmer_dashboard') + '#offersSection')

@app.route('/api/order/harvest-update', methods=['POST'])
@app.route('/farmer/order/harvest-update/<int:order_id>', methods=['POST'])
@login_required
def update_order_harvest(order_id=None):
    """Farmer updates harvest progress and uploads fresh produce photos."""
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'
    data = request.get_json(silent=True) if request.is_json else request.form

    target_order_id = order_id or data.get('order_id')
    if not target_order_id:
        return jsonify({'success': False, 'message': 'Order ID required'}), 400

    target_order_id = int(target_order_id)
    harvest_status = data.get('harvest_status', 'Harvesting in Progress').strip()
    harvested_qty = data.get('harvested_quantity')
    harvest_notes = (data.get('harvest_notes') or '').strip()

    fresh_image = None
    if 'fresh_image' in request.files:
        file = request.files['fresh_image']
        if file and file.filename != '':
            fresh_image = validate_and_save_image(file)

    ok, msg = update_order_harvest_and_quality(
        target_order_id, harvest_status,
        harvested_qty=harvested_qty,
        harvest_notes=harvest_notes,
        fresh_image=fresh_image,
        actor='Farmer'
    )

    if not ok:
        if is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(f"Error updating harvest: {msg}", "danger")
        return redirect(request.referrer or url_for('farmer_dashboard'))

    if is_json:
        return jsonify({'success': True, 'message': msg})
    flash(f"🌾 Harvest updated to '{harvest_status}'!", "success")
    return redirect(request.referrer or url_for('track_order', order_id=target_order_id))

@app.route('/api/order/quality-decision', methods=['POST'])
@app.route('/buyer/order/quality-decision/<int:order_id>', methods=['POST'])
@login_required
def order_quality_decision(order_id=None):
    """Buyer approves produce quality or flags an issue."""
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'
    data = request.get_json(silent=True) if request.is_json else request.form

    target_order_id = order_id or data.get('order_id')
    if not target_order_id:
        return jsonify({'success': False, 'message': 'Order ID required'}), 400

    decision = data.get('decision', 'approve').strip().lower()
    notes = (data.get('notes') or '').strip()

    ok, msg = buyer_quality_decision(int(target_order_id), g.user['id'], decision, notes=notes)
    if not ok:
        if is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(f"Action failed: {msg}", "danger")
        return redirect(request.referrer or url_for('buyer_dashboard'))

    if is_json:
        return jsonify({'success': True, 'message': msg})
    if decision == 'approve':
        flash("✅ Produce quality approved! You can now proceed to schedule pickup / delivery.", "success")
    else:
        flash("⚠️ Quality issue recorded and farmer notified.", "warning")
    return redirect(request.referrer or url_for('track_order', order_id=target_order_id))

@app.route('/api/order/delivery-schedule', methods=['POST'])
@app.route('/order/delivery-schedule/<int:order_id>', methods=['POST'])
@login_required
def schedule_delivery(order_id=None):
    """Buyer or Farmer schedules/updates pickup and delivery details."""
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'
    data = request.get_json(silent=True) if request.is_json else request.form

    target_order_id = order_id or data.get('order_id')
    if not target_order_id:
        return jsonify({'success': False, 'message': 'Order ID required'}), 400

    delivery_mode = data.get('delivery_mode')
    pickup_datetime = data.get('pickup_datetime')
    delivery_partner = data.get('delivery_partner')
    delivery_status = data.get('delivery_status')
    notes = data.get('notes')

    actor = 'Buyer' if g.user['role'] == 'buyer' else ('Farmer' if g.user['role'] == 'farmer' else 'Admin')
    ok, msg = update_order_delivery_schedule(
        int(target_order_id),
        delivery_mode=delivery_mode,
        pickup_datetime=pickup_datetime,
        delivery_partner=delivery_partner,
        delivery_status=delivery_status,
        notes=notes,
        actor=actor
    )

    if not ok:
        if is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(f"Logistics update failed: {msg}", "danger")
        return redirect(request.referrer or url_for('track_order', order_id=target_order_id))

    if is_json:
        return jsonify({'success': True, 'message': msg})
    flash("🚚 Delivery logistics updated successfully!", "success")
    return redirect(request.referrer or url_for('track_order', order_id=target_order_id))

@app.route('/api/order/handover-verify', methods=['POST'])
@app.route('/order/handover-verify/<int:order_id>', methods=['POST'])
@login_required
def verify_handover(order_id=None):
    """
    Secure product handover verification using 6-digit OTP or QR token.
    Prevents duplicate verification and updates order status to Delivered.
    """
    is_json = request.is_json or request.headers.get('Accept') == 'application/json'
    data = request.get_json(silent=True) if request.is_json else request.form

    target_order_id = order_id or data.get('order_id')
    if not target_order_id:
        return jsonify({'success': False, 'message': 'Order ID required'}), 400

    otp_or_token = (data.get('otp') or data.get('token') or data.get('handover_otp') or '').strip()
    delivered_quantity = data.get('delivered_quantity') or data.get('quantity')

    if not otp_or_token:
        if is_json:
            return jsonify({'success': False, 'message': '6-digit OTP or QR token required'}), 400
        flash("Please enter the 6-digit OTP or scan the Handover QR code.", "danger")
        return redirect(request.referrer or url_for('track_order', order_id=target_order_id))

    if not delivered_quantity:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT requested_quantity FROM enquiries WHERE id = ?", (target_order_id,))
        row = cursor.fetchone()
        conn.close()
        delivered_quantity = row['requested_quantity'] if row else 0

    ok, msg = verify_order_handover(int(target_order_id), otp_or_token, delivered_quantity, user_id=g.user['id'])

    if not ok:
        if is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(f"Handover verification error: {msg}", "danger")
        return redirect(request.referrer or url_for('track_order', order_id=target_order_id))

    if is_json:
        return jsonify({'success': True, 'message': msg})
    flash("🎉 Product handover successfully verified! Order marked as Delivered.", "success")
    return redirect(url_for('track_order', order_id=target_order_id))

@app.route('/order/<int:order_id>/handover-qr')
@login_required
def order_handover_qr(order_id):
    """Generate PNG QR code for order handover verification."""
    import io
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, handover_otp, handover_qr_token FROM enquiries WHERE id = ?", (order_id,))
    order = cursor.fetchone()
    conn.close()
    if not order or not order['handover_qr_token']:
        abort(404)
    qr_data = f"FARMFRESH:ORDER:{order['id']}:OTP:{order['handover_otp']}:TOKEN:{order['handover_qr_token']}"
    img_bytes = generate_qr_bytes(qr_data)
    return send_file(io.BytesIO(img_bytes), mimetype='image/png')

# ==========================================
# In-App Notifications Center (Section 12)
# ==========================================

@app.route('/profile')
@login_required
def user_profile():
    if g.user['role'] == 'farmer':
        return redirect(url_for('farmer_dashboard'))
    elif g.user['role'] == 'buyer':
        return redirect(url_for('buyer_dashboard'))
    return redirect(url_for('admin_dashboard'))

@app.route('/notifications')
@login_required
def notifications_view():
    notifications = get_user_notifications(g.user['id'], limit=50)
    return render_template('notifications.html', notifications=notifications)

@app.route('/notification/read/<int:notif_id>')
@login_required
def read_notification(notif_id):
    mark_notification_read(notif_id, g.user['id'])
    next_url = request.args.get('next')
    if next_url:
        return redirect(next_url)
    return redirect(url_for('notifications_view'))

@app.route('/notification/read-all', methods=['POST'])
@login_required
def read_all_notifications():
    mark_all_notifications_read(g.user['id'])
    flash("All notifications marked as read.", "info")
    return redirect(url_for('notifications_view'))

@app.route('/api/notifications/unread-count')
def api_unread_notifications_count():
    if not g.user:
        return jsonify({'unread': 0})
    count = get_unread_notifications_count(g.user['id'])
    return jsonify({'unread': count})

# ==========================================
# Waste Reduction Analytics (Section 13)
# ==========================================

@app.route('/analytics')
def analytics_view():
    """
    Role-aware & Public Waste Reduction Analytics:
    - Guests/Visitors: Public platform waste reduction statistics without login barrier
    - Farmers: Farmer-specific produce waste metrics + platform benchmarks
    - Buyers: Buyer-specific purchase & rescued produce contribution + platform benchmarks
    - Admins: Complete platform metrics & management KPIs
    """
    timeframe = request.args.get('timeframe', 'all') # 'all', 'month', 'week'
    conn = get_db()
    cursor = conn.cursor()

    user_role = g.user['role'] if g.user else 'guest'
    is_farmer = (user_role == 'farmer')
    is_buyer = (user_role == 'buyer')
    is_admin = (user_role == 'admin')

    # Time filter clause
    time_clause = ""
    if timeframe == 'month':
        time_clause = " AND (julianday('now') - julianday(created_at)) <= 30"
    elif timeframe == 'week':
        time_clause = " AND (julianday('now') - julianday(created_at)) <= 7"

    # ==========================================
    # 1. Platform-Wide Baseline Aggregates
    # ==========================================
    cursor.execute(f"SELECT COALESCE(SUM(quantity), 0) FROM listings WHERE 1=1 {time_clause}")
    total_qty_listed = cursor.fetchone()[0]

    cursor.execute(f"SELECT COALESCE(SUM(quantity), 0) FROM listings WHERE status = 'Available' {time_clause}")
    available_qty = cursor.fetchone()[0]

    cursor.execute("""
        SELECT COUNT(*), COALESCE(SUM(COALESCE(e.total_price, e.requested_quantity * l.price_per_unit)), 0),
               COALESCE(SUM(e.requested_quantity), 0)
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.status IN ('Completed', 'Delivered')
    """)
    completed_orders_data = cursor.fetchone()
    completed_orders_count = completed_orders_data[0]
    total_sales_revenue = completed_orders_data[1]
    total_qty_sold = completed_orders_data[2]

    cursor.execute(f"""
        SELECT COALESCE(SUM(quantity), 0) FROM listings 
        WHERE (status = 'Sold' OR rescued_from_waste = 1) {time_clause}
    """)
    confirmed_rescued_kg = cursor.fetchone()[0]
    if confirmed_rescued_kg == 0 and total_qty_sold > 0:
        confirmed_rescued_kg = total_qty_sold

    cursor.execute(f"""
        SELECT category, COUNT(*) as count, COALESCE(SUM(quantity), 0) as total_kg
        FROM listings WHERE 1=1 {time_clause}
        GROUP BY category
    """)
    category_breakdown = cursor.fetchall()

    cursor.execute(f"""
        SELECT crop_name, category, COALESCE(SUM(quantity), 0) as total_kg,
               COALESCE(SUM(quantity * price_per_unit), 0) as est_value
        FROM listings WHERE 1=1 {time_clause}
        GROUP BY crop_name, category
        ORDER BY total_kg DESC LIMIT 6
    """)
    top_crops = cursor.fetchall()

    # ==========================================
    # 2. Role-Specific Metric Calculations
    # ==========================================
    farmer_metrics = None
    buyer_metrics = None
    admin_metrics = None

    if is_farmer:
        f_id = g.user['id']
        cursor.execute(f"SELECT COALESCE(SUM(quantity), 0) FROM listings WHERE farmer_id = ? {time_clause}", (f_id,))
        f_listed = cursor.fetchone()[0]

        cursor.execute(f"SELECT COALESCE(SUM(quantity), 0) FROM listings WHERE farmer_id = ? AND status = 'Available' {time_clause}", (f_id,))
        f_avail = cursor.fetchone()[0]

        cursor.execute("""
            SELECT COUNT(*), COALESCE(SUM(COALESCE(e.total_price, e.requested_quantity * l.price_per_unit)), 0),
                   COALESCE(SUM(e.requested_quantity), 0)
            FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            WHERE l.farmer_id = ? AND e.status IN ('Completed', 'Delivered')
        """, (f_id,))
        f_sales = cursor.fetchone()
        f_orders_count = f_sales[0]
        f_revenue = f_sales[1]
        f_sold = f_sales[2]

        f_waste_pct = (f_sold / f_listed * 100) if f_listed > 0 else 0.0

        farmer_metrics = {
            'total_listed': f_listed,
            'total_sold': f_sold,
            'remaining_stock': f_avail,
            'total_earnings': f_revenue,
            'rescued_kg': f_sold,
            'waste_reduction_pct': f_waste_pct,
            'orders_count': f_orders_count
        }

    elif is_buyer:
        b_id = g.user['id']
        b_email = g.user['email'] if (g.user and 'email' in g.user.keys()) else ''
        cursor.execute("""
            SELECT COUNT(*),
                   COALESCE(SUM(e.requested_quantity), 0),
                   COALESCE(SUM(COALESCE(e.total_price, e.requested_quantity * l.price_per_unit)), 0)
            FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            WHERE (e.buyer_id = ? OR e.buyer_email = ?)
              AND e.status IN ('Completed', 'Delivered', 'Paid', 'Accepted', 'Order Accepted', 'Processing', 'Packed', 'Ready for Pickup', 'Out for Delivery')
        """, (b_id, b_email))
        b_data = cursor.fetchone()
        b_orders = b_data[0]
        b_purchased_qty = b_data[1]
        b_spent = b_data[2]

        cursor.execute("""
            SELECT COALESCE(SUM(e.requested_quantity), 0)
            FROM enquiries e
            WHERE (e.buyer_id = ? OR e.buyer_email = ?)
              AND e.status IN ('Completed', 'Delivered')
        """, (b_id, b_email))
        b_rescued = cursor.fetchone()[0]

        # Estimated savings vs market prices (~15% below mandi markups)
        b_saved = b_spent * 0.15

        buyer_metrics = {
            'orders_count': b_orders,
            'purchased_qty': b_purchased_qty,
            'total_spending': b_spent,
            'rescued_kg': b_rescued,
            'money_saved': b_saved
        }

    elif is_admin:
        cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'farmer' AND is_active = 1")
        adm_farmers = cursor.fetchone()[0]

        cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'buyer' AND is_active = 1")
        adm_buyers = cursor.fetchone()[0]

        cursor.execute("SELECT COUNT(*) FROM listings")
        adm_listings = cursor.fetchone()[0]

        admin_metrics = {
            'total_farmers': adm_farmers,
            'total_buyers': adm_buyers,
            'total_listings': adm_listings,
            'completed_orders': completed_orders_count,
            'total_rescued_kg': confirmed_rescued_kg,
            'platform_revenue': total_sales_revenue
        }

    conn.close()

    # Environmental impact calculations based on FAO agri-waste benchmarks:
    # ~1.9 kg CO2e prevented per kg agricultural produce rescued from landfill decomposition
    # ~230 liters embedded water conserved per kg horticultural produce
    co2e_prevented = confirmed_rescued_kg * 1.9
    water_saved_liters = confirmed_rescued_kg * 230

    return render_template(
        'analytics.html',
        timeframe=timeframe,
        total_qty_listed=total_qty_listed,
        available_qty=available_qty,
        total_qty_sold=total_qty_sold,
        completed_orders_count=completed_orders_count,
        total_sales_revenue=total_sales_revenue,
        confirmed_rescued_kg=confirmed_rescued_kg,
        co2e_prevented=co2e_prevented,
        water_saved_liters=water_saved_liters,
        category_breakdown=category_breakdown,
        top_crops=top_crops,
        user_role=user_role,
        is_farmer=is_farmer,
        is_buyer=is_buyer,
        is_admin=is_admin,
        farmer_metrics=farmer_metrics,
        buyer_metrics=buyer_metrics,
        admin_metrics=admin_metrics
    )

# ==========================================
# Role-Specific Dashboards
# ==========================================

@app.route('/farmer/dashboard')
@app.route('/dashboard/farmer')
@app.route('/seller/dashboard')
@app.route('/dashboard/seller')
@login_required
@farmer_required
def farmer_dashboard():
    """
    Farmer Dashboard AI 2.0 with real calculated metrics:
    1. Total Products Listed
    2. Available Produce Quantity (kg)
    3. Pending Orders
    4. Completed Sales
    5. Produce at Risk (kg)
    6. Total Sales Revenue (₹)
    Plus AI Freshness Queue, Price Suggestions, Matching Buyers, and Waste Impact.
    """
    conn = get_db()
    cursor = conn.cursor()
    farmer_id = g.user['id']

    # 1. Total Products Listed
    cursor.execute("SELECT COUNT(*) FROM listings WHERE farmer_id = ?", (farmer_id,))
    total_products_listed = cursor.fetchone()[0]

    # 2. Available Produce Quantity
    cursor.execute("""
        SELECT COALESCE(SUM(quantity), 0) FROM listings 
        WHERE farmer_id = ? AND status = 'Available'
    """, (farmer_id,))
    available_produce_qty = cursor.fetchone()[0]

    # 3. Pending Orders
    cursor.execute("""
        SELECT COUNT(*) FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE l.farmer_id = ? AND e.status = 'Pending'
    """, (farmer_id,))
    pending_orders_count = cursor.fetchone()[0]

    # 4. Completed Sales
    cursor.execute("""
        SELECT COUNT(*) FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE l.farmer_id = ? AND e.status IN ('Completed', 'Delivered')
    """, (farmer_id,))
    completed_sales_count = cursor.fetchone()[0]

    # 5. Produce at Risk (kg)
    cursor.execute("""
        SELECT COALESCE(SUM(quantity), 0) FROM listings 
        WHERE farmer_id = ? AND status = 'Available' 
        AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale' OR freshness_grade = 'Urgent')
    """, (farmer_id,))
    produce_at_risk_qty = cursor.fetchone()[0]

    # 6. Total Sales Revenue (₹)
    cursor.execute("""
        SELECT COALESCE(SUM(COALESCE(e.total_price, e.requested_quantity * l.price_per_unit)), 0)
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE l.farmer_id = ? AND e.status IN ('Completed', 'Delivered')
    """, (farmer_id,))
    total_sales_revenue = cursor.fetchone()[0]

    # Pending Payments (Accepted / Packed / Shipped awaiting settlement)
    cursor.execute("""
        SELECT COALESCE(SUM(COALESCE(e.total_price, e.requested_quantity * l.price_per_unit)), 0)
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE l.farmer_id = ? AND e.status IN ('Accepted', 'Packed', 'Shipped', 'Ready for Collection')
    """, (farmer_id,))
    pending_payments = cursor.fetchone()[0]

    # Farmer's listings
    cursor.execute("""
        SELECT * FROM listings 
        WHERE farmer_id = ? 
        ORDER BY created_at DESC
    """, (farmer_id,))
    my_listings = cursor.fetchall()

    # Enquiries / Orders received for farmer's listings
    cursor.execute("""
        SELECT e.*, l.crop_name, l.unit, l.price_per_unit, l.status as listing_status, l.photo
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE l.farmer_id = ?
        ORDER BY e.created_at DESC
    """, (farmer_id,))
    received_orders = cursor.fetchall()

    # Attention & Status counts
    attention_count = sum(1 for item in my_listings if is_needs_attention(item))
    active_count = sum(1 for item in my_listings if item['status'] == 'Available')
    sold_count = sum(1 for item in my_listings if item['status'] == 'Sold')

    # Unsold Produce Value at Risk
    unsold_produce_value = sum(
        (float(item['quantity']) * float(item['price_per_unit']))
        for item in my_listings if item['status'] == 'Available'
    )
    estimated_profit = round(total_sales_revenue * 0.40, 2)

    # Food Waste Reduction Impact for this farmer
    cursor.execute("""
        SELECT COALESCE(SUM(e.requested_quantity), 0)
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE l.farmer_id = ? AND e.status IN ('Completed', 'Delivered')
    """, (farmer_id,))
    rescued_produce_kg = cursor.fetchone()[0]
    co2_saved_kg = round(rescued_produce_kg * 1.9, 1)
    water_saved_liters = int(rescued_produce_kg * 250)

    # AI Freshness Prediction & Priority Clearance Queue
    freshness_queue = []
    recommended_buyers = []
    seen_buyer_ids = set()

    for item in my_listings:
        if item['status'] == 'Available':
            f_eval = predict_freshness(
                item['crop_name'],
                item['harvest_date'],
                item['quantity'],
                item['unit'],
                item['storage_condition'] if 'storage_condition' in item.keys() else 'Ambient / Room Temperature'
            )
            price_eval = recommend_smart_price(
                item['crop_name'],
                item['quantity'],
                f_eval['freshness_grade'],
                location=item['district'],
                current_price=item['price_per_unit'],
                db_conn=conn
            )
            freshness_queue.append({
                'listing': item,
                'freshness': f_eval,
                'price_rec': price_eval
            })

            # Match buyers for this listing
            item_buyers = match_smart_buyers(dict(item), top_n=3, db_conn=conn)
            for b in item_buyers:
                if b['buyer_id'] not in seen_buyer_ids:
                    b['for_crop'] = item['crop_name']
                    b['for_listing_id'] = item['id']
                    recommended_buyers.append(b)
                    seen_buyer_ids.add(b['buyer_id'])

    # Sort clearance queue: Priority Rank 1 (Urgent) first, then lowest remaining hours
    freshness_queue.sort(key=lambda x: (x['freshness']['priority_rank'], x['freshness']['remaining_hours']))
    recommended_buyers.sort(key=lambda b: b['match_percentage'], reverse=True)

    conn.close()

    # Farmer payments and transaction history
    farmer_payments = get_farmer_payments(farmer_id)
    farmer_weather_alerts = get_weather_alerts()
    submitted_offers = get_farmer_offers(farmer_id)
    paid_orders_revenue = sum(float(p['amount']) for p in farmer_payments if p['payment_status'] == 'Paid')
    cod_pending_revenue = sum(float(p['amount']) for p in farmer_payments if p['payment_status'] == 'COD Pending')

    return render_template(
        'farmer_dashboard.html',
        listings=my_listings,
        orders=received_orders,
        enquiries=received_orders,  # backwards-compatibility
        submitted_offers=submitted_offers,
        total_products_listed=total_products_listed,
        available_produce_qty=available_produce_qty,
        pending_orders_count=pending_orders_count,
        completed_sales_count=completed_sales_count,
        produce_at_risk_qty=produce_at_risk_qty,
        total_sales_revenue=total_sales_revenue,
        pending_payments=pending_payments,
        unsold_produce_value=unsold_produce_value,
        estimated_profit=estimated_profit,
        attention_count=attention_count,
        active_count=active_count,
        sold_count=sold_count,
        pending_enquiries_count=pending_orders_count,
        rescued_produce_kg=rescued_produce_kg,
        co2_saved_kg=co2_saved_kg,
        water_saved_liters=water_saved_liters,
        freshness_queue=freshness_queue,
        recommended_buyers=recommended_buyers[:6],
        payments=farmer_payments,
        weather_alerts=farmer_weather_alerts[:3],
        paid_orders_revenue=paid_orders_revenue,
        cod_pending_revenue=cod_pending_revenue,
        farmer_rescue_products=get_farmer_rescue_products(farmer_id),
        farmer_meetings=get_farmer_meetings(farmer_id),
        farmer_direct_sales=get_direct_sales_for_user(farmer_id, 'farmer'),
        farmer_verification=get_seller_verification_by_farmer_id(farmer_id),
        seller_reviews_data=get_seller_product_reviews_dashboard(farmer_id),
        farmer_reviews=get_farmer_reviews(farmer_id),
        farmer_rating_summary=get_farmer_rating_summary(farmer_id),
        farmer_reschedule_requests=get_reschedule_requests_for_user(farmer_id, 'farmer'),
        active_broadcasts=get_active_broadcast_announcements(role='farmer', district=g.user.get('district') or g.user.get('location'))
    )

@app.route('/buyer/dashboard')
@app.route('/dashboard/buyer')
@login_required
@buyer_required
def buyer_dashboard():
    conn = get_db()
    cursor = conn.cursor()

    # Enquiries sent by this buyer
    cursor.execute("""
        SELECT e.*, l.farmer_id, l.crop_name, l.unit, l.price_per_unit, l.village_town, l.district, 
               l.farmer_name, l.farmer_phone, l.whatsapp_number, l.status as listing_status, l.photo,
               l.freshness_grade, l.quality_grade
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.buyer_id = ? OR e.buyer_email = ?
        ORDER BY e.created_at DESC
    """, (g.user['id'], g.user['email']))
    raw_orders = cursor.fetchall()
    my_orders = []
    for ro in raw_orders:
        o_dict = dict(ro)
        # Check if buyer already reviewed this specific delivered order
        cursor.execute("""
            SELECT id, rating, review_title, comment, quality_rating, delivery_rating, communication_rating, created_at
            FROM buyer_reviews
            WHERE buyer_id = ? AND order_id = ?
        """, (g.user['id'], o_dict['id']))
        rev_row = cursor.fetchone()
        if rev_row:
            o_dict['has_review'] = True
            o_dict['review'] = dict(rev_row)
            o_dict['review_rating'] = rev_row['rating']
            o_dict['is_review_eligible'] = False
        else:
            o_dict['has_review'] = False
            o_dict['review'] = None
            o_dict['review_rating'] = None
            o_dict['is_review_eligible'] = (o_dict['status'] in ('Delivered', 'Completed'))
        my_orders.append(o_dict)

    # Buyer's posted procurement requirements
    cursor.execute("""
        SELECT * FROM buyer_requirements 
        WHERE buyer_id = ? 
        ORDER BY created_at DESC
    """, (g.user['id'],))
    my_requirements = cursor.fetchall()

    # Favorite Farmers
    my_favorites = get_buyer_favorites(g.user['id'])

    # Coordinates of this buyer
    b_lat, b_lng, b_dist = get_coordinates_for_location(g.user['location'])

    # Available Produce nearby with Haversine distance
    cursor.execute("""
        SELECT l.*, u.phone as farmer_user_phone
        FROM listings l
        JOIN users u ON l.farmer_id = u.id
        WHERE l.status = 'Available'
        ORDER BY l.created_at DESC
        LIMIT 25
    """)
    all_available = cursor.fetchall()

    nearby_produce = []
    for item in all_available:
        item_dict = dict(item)
        f_lat, f_lng, _ = get_coordinates_for_location(item['village_town'], item['district'])
        dist_info = calculate_haversine_distance(f_lat, f_lng, b_lat, b_lng)
        item_dict['distance_km'] = dist_info['distance_km']
        item_dict['transit_text'] = dist_info['transit_text']
        item_dict['is_favorited'] = is_farmer_favorited(g.user['id'], item['farmer_id'])
        nearby_produce.append(item_dict)

    nearby_produce.sort(key=lambda x: x['distance_km'])

    # AI Recommended Produce based on buyer business type
    user_type = (g.user['user_type'] or '').lower()
    recommended_produce = []
    for item in nearby_produce:
        crop_low = item['crop_name'].lower()
        if 'hotel' in user_type or 'restaurant' in user_type:
            if any(k in crop_low for k in ['tomato', 'shallot', 'onion', 'chilli', 'potato', 'rice', 'ginger', 'brinjal']):
                recommended_produce.append(item)
        elif 'supermarket' in user_type:
            if 'quality_grade' in item.keys() and item['quality_grade'] in ['Grade A', 'Grade B']:
                recommended_produce.append(item)
        elif 'processing' in user_type:
            if any(k in crop_low for k in ['tomato', 'mango', 'chilli', 'onion']):
                recommended_produce.append(item)
        else:
            recommended_produce.append(item)

    if not recommended_produce:
        recommended_produce = nearby_produce[:6]

    # Active Orders needing live tracking
    active_orders = [o for o in my_orders if o['status'] in ['Pending', 'Accepted', 'Packed', 'Shipped', 'Ready for Collection', 'Order Placed', 'Order Accepted', 'Processing', 'Ready for Pickup', 'Out for Delivery']]

    # Buyer payments and transaction history
    buyer_payments = get_buyer_payments(g.user['id'])
    received_offers = get_buyer_received_offers(g.user['id'])

    # Calculated KPIs for Buyer Portal
    total_orders = len(my_orders)
    total_purchased_qty = sum(
        float(o['requested_quantity'] or 0.0)
        for o in my_orders
        if o['status'] in ['Completed', 'Delivered', 'Paid', 'Accepted', 'Order Accepted', 'Processing', 'Packed', 'Ready for Pickup', 'Out for Delivery', 'Shipped', 'Ready for Collection']
    )
    total_spending = sum(
        float(o['total_price'] or (float(o['requested_quantity'] or 0.0) * float(o['price_per_unit'] or 0.0)))
        for o in my_orders
        if o['status'] in ['Completed', 'Delivered', 'Paid']
    )
    buyer_rescued_kg = sum(
        float(o['requested_quantity'] or 0.0)
        for o in my_orders
        if o['status'] in ['Completed', 'Delivered']
    )

    conn.close()

    return render_template(
        'buyer_dashboard.html',
        orders=my_orders,
        enquiries=my_orders,  # backward compatibility
        requirements=my_requirements,
        received_offers=received_offers,
        my_favorites=my_favorites,
        nearby_produce=nearby_produce[:8],
        recommended_produce=recommended_produce[:6],
        active_orders=active_orders,
        payments=buyer_payments,
        total_orders=total_orders,
        total_purchased_qty=total_purchased_qty,
        total_spending=total_spending,
        buyer_rescued_kg=buyer_rescued_kg,
        shared_rescue_products=get_shared_rescue_products()[:8],
        buyer_meetings=get_buyer_meetings(g.user['id']),
        buyer_direct_sales=get_direct_sales_for_user(g.user['id'], 'buyer'),
        buyer_reschedule_requests=get_reschedule_requests_for_user(g.user['id'], 'buyer'),
        reviewable_items=get_completed_transactions_for_review(g.user['id']),
        buyer_submitted_reviews=get_buyer_reviews_submitted(g.user['id']),
        active_broadcasts=get_active_broadcast_announcements(role='buyer', district=g.user.get('district') or g.user.get('location'))
    )

@app.route('/admin/dashboard')
@app.route('/dashboard/admin')
@login_required
@admin_required
def admin_dashboard():
    conn = get_db()
    cursor = conn.cursor()

    # Platform Stats
    cursor.execute("SELECT COUNT(*) FROM users WHERE is_active = 1")
    total_users = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'farmer' AND is_active = 1")
    total_farmers = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'buyer' AND is_active = 1")
    total_buyers = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM listings")
    total_listings = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available'")
    available_listings = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Sold'")
    sold_listings = cursor.fetchone()[0]

    cursor.execute("""
        SELECT COUNT(*) FROM listings 
        WHERE status = 'Available' AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale')
    """)
    urgent_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM enquiries")
    total_enquiries = cursor.fetchone()[0]

    cursor.execute("""
        SELECT COALESCE(SUM(COALESCE(e.total_price, e.requested_quantity * l.price_per_unit)), 0)
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.status IN ('Completed', 'Delivered')
    """)
    platform_revenue = cursor.fetchone()[0]

    # Total Rescued kg verified
    cursor.execute("""
        SELECT COALESCE(SUM(e.requested_quantity), 0)
        FROM enquiries e
        WHERE e.status IN ('Completed', 'Delivered')
    """)
    total_rescued_kg = cursor.fetchone()[0]

    # All Users
    cursor.execute("SELECT * FROM users ORDER BY created_at DESC")
    all_users = cursor.fetchall()

    # All Listings
    cursor.execute("""
        SELECT l.*, u.email as farmer_email 
        FROM listings l 
        JOIN users u ON l.farmer_id = u.id 
        ORDER BY l.created_at DESC
    """)
    all_listings = cursor.fetchall()

    # Recent Platform Enquiries / Orders
    cursor.execute("""
        SELECT e.*, l.crop_name, l.farmer_name
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        ORDER BY e.created_at DESC LIMIT 20
    """)
    all_enquiries = cursor.fetchall()

    # Activity Logs
    cursor.execute("SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 30")
    recent_logs = cursor.fetchall()

    # Demonstration Listings Count
    cursor.execute("SELECT COUNT(*) FROM listings WHERE farmer_name LIKE '[DEMO]%'")
    demo_listings_count = cursor.fetchone()[0]

    # AI Demand Prediction data
    demand_summary = predict_market_demand(conn)

    # Payments & Transactions Audit
    admin_payments = get_admin_payments(limit=100)
    paid_payments_count = len([p for p in admin_payments if p['payment_status'] == 'Paid'])
    pending_payments_count = len([p for p in admin_payments if p['payment_status'] in ('Pending', 'COD Pending')])
    failed_payments_count = len([p for p in admin_payments if p['payment_status'] in ('Failed', 'Cancelled')])
    total_payment_volume = sum(float(p['amount']) for p in admin_payments if p['payment_status'] == 'Paid')
    refund_requests = [p for p in admin_payments if p['refund_status'] == 'Requested']

    # Announcements
    announcements = get_all_broadcast_announcements(limit=100)
    cursor.execute("SELECT COUNT(*) FROM broadcast_announcements WHERE is_active = 1")
    active_announcements_count = cursor.fetchone()[0]

    # Email & User verification stats
    smtp_config = email_service.get_smtp_config()
    email_logs = get_recent_email_activity_logs(limit=30)
    cursor.execute("SELECT COUNT(*) FROM users WHERE email_verified = 1")
    verified_users_count = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM users WHERE email_verified = 0 OR email_verified IS NULL")
    unverified_users_count = cursor.fetchone()[0]

    # Direct Meetings & Direct Sales review
    cursor.execute("SELECT * FROM direct_meetings ORDER BY id DESC LIMIT 50")
    all_meetings = cursor.fetchall()
    cursor.execute("SELECT * FROM direct_sales ORDER BY id DESC LIMIT 50")
    all_direct_sales = cursor.fetchall()

    conn.close()

    return render_template(
        'admin_dashboard.html',
        total_users=total_users,
        announcements=announcements,
        active_announcements_count=active_announcements_count,
        smtp_config=smtp_config,
        email_logs=email_logs,
        sent_emails=email_service.get_sent_emails(30),
        default_templates=email_service.DEFAULT_COMMUNICATION_TEMPLATES,
        verified_users_count=verified_users_count,
        unverified_users_count=unverified_users_count,
        meetings=all_meetings,
        direct_sales=all_direct_sales,
        total_farmers=total_farmers,
        total_buyers=total_buyers,
        total_listings=total_listings,
        available_listings=available_listings,
        sold_listings=sold_listings,
        urgent_count=urgent_count,
        total_enquiries=total_enquiries,
        platform_revenue=platform_revenue,
        total_rescued_kg=total_rescued_kg,
        demo_listings_count=demo_listings_count,
        users=all_users,
        listings=all_listings,
        enquiries=all_enquiries,
        logs=recent_logs,
        demand_summary=demand_summary,
        payments=admin_payments,
        paid_payments_count=paid_payments_count,
        pending_payments_count=pending_payments_count,
        failed_payments_count=failed_payments_count,
        total_payment_volume=total_payment_volume,
        refund_requests=refund_requests,
        seller_verifications=get_all_seller_verifications(),
        verification_stats=get_verification_stats(),
        buyer_reviews=get_all_buyer_reviews(),
        razorpay_key_id=get_razorpay_key_id(),
        razorpay_secret_configured=bool(get_razorpay_key_secret()),
        razorpay_webhook_configured=bool(get_razorpay_webhook_secret()),
        razorpay_mode=get_razorpay_mode()
    )

@app.route('/admin/razorpay/save-config', methods=['POST'])
@login_required
@admin_required
def admin_save_razorpay_config():
    key_id = request.form.get('razorpay_key_id', '').strip()
    key_secret = request.form.get('razorpay_key_secret', '').strip()
    webhook_secret = request.form.get('razorpay_webhook_secret', '').strip()

    effective_secret = key_secret or (get_razorpay_key_secret() or '')
    if not key_id or not effective_secret:
        flash("Both Razorpay Key ID and Key Secret are required.", "danger")
        return redirect(url_for('admin_dashboard') + '#payments')

    if not (key_id.startswith('rzp_test_') or key_id.startswith('rzp_live_')):
        flash("Invalid Razorpay Key ID format. Must start with rzp_test_ or rzp_live_.", "danger")
        return redirect(url_for('admin_dashboard') + '#payments')

    from email_service import set_system_setting
    set_system_setting('RAZORPAY_KEY_ID', key_id)
    os.environ['RAZORPAY_KEY_ID'] = key_id

    if key_secret:
        set_system_setting('RAZORPAY_KEY_SECRET', key_secret)
        os.environ['RAZORPAY_KEY_SECRET'] = key_secret

    if webhook_secret:
        set_system_setting('RAZORPAY_WEBHOOK_SECRET', webhook_secret)
        os.environ['RAZORPAY_WEBHOOK_SECRET'] = webhook_secret

    conn_check = test_razorpay_connection(key_id, effective_secret)
    if conn_check['connected']:
        flash(f"✅ Razorpay credentials saved & verified! {conn_check['message']}", "success")
    else:
        flash(f"⚠️ Razorpay credentials saved, but live API verification failed: {conn_check['message']}", "warning")
    return redirect(url_for('admin_dashboard') + '#payments')

@app.route('/api/admin/razorpay/test', methods=['POST'])
@login_required
@admin_required
def api_admin_test_razorpay():
    data = request.get_json(silent=True) or {}
    key_id = (data.get('razorpay_key_id') or '').strip() or None
    key_secret = (data.get('razorpay_key_secret') or '').strip() or None
    result = test_razorpay_connection(key_id, key_secret)
    return jsonify(result), 200

@app.route('/admin/toggle-user-status/<int:user_id>', methods=['POST'])
@login_required
@admin_required
def admin_toggle_user_status(user_id):
    if user_id == g.user['id']:
        flash("You cannot deactivate your own admin account.", "danger")
        return redirect(url_for('admin_dashboard'))

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, is_active FROM users WHERE id = ?", (user_id,))
    target = cursor.fetchone()

    if target:
        new_active = 0 if target['is_active'] == 1 else 1
        cursor.execute("UPDATE users SET is_active = ? WHERE id = ?", (new_active, user_id))
        conn.commit()
        status_label = "Activated" if new_active == 1 else "Deactivated"
        log_activity(f"User {status_label}", f"Admin changed status of user #{user_id} ({target['name']}) to {status_label}")
        flash(f"User '{target['name']}' has been {status_label.lower()}.", "info")
    else:
        flash("User not found.", "warning")

    conn.close()
    return redirect(url_for('admin_dashboard'))

@app.route('/admin/delete-user/<int:user_id>', methods=['POST'])
@login_required
@admin_required
def admin_delete_user(user_id):
    if user_id == g.user['id']:
        flash("You cannot delete your own admin account.", "danger")
        return redirect(url_for('admin_dashboard'))

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT name, email, role FROM users WHERE id = ?", (user_id,))
    target_user = cursor.fetchone()

    if target_user:
        cursor.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
        log_activity("User Deleted", f"Admin deleted {target_user['role']} {target_user['name']} ({target_user['email']})")
        flash(f"User '{target_user['name']}' has been removed from the platform.", "info")
    else:
        flash("User not found.", "warning")

    conn.close()
    return redirect(url_for('admin_dashboard'))

@app.route('/admin/sample-data/remove', methods=['POST'])
@login_required
@admin_required
def admin_remove_sample_data():
    try:
        from seed_vegetables import remove_sample_data
        count = remove_sample_data()
        log_activity("Sample Data Removed", f"Admin removed {count} demonstration vegetable listings and sample accounts.")
        flash(f"Successfully removed {count} demonstration vegetable listings from the platform.", "info")
    except Exception as e:
        flash(f"Error removing sample data: {e}", "danger")
    return redirect(url_for('admin_dashboard'))

@app.route('/admin/sample-data/reset', methods=['POST'])
@login_required
@admin_required
def admin_reset_sample_data():
    try:
        from seed_vegetables import reset_sample_data
        removed, inserted = reset_sample_data()
        log_activity("Sample Data Reset", f"Admin reset demonstration vegetable listings (removed {removed}, seeded {inserted}).")
        flash(f"Successfully refreshed {inserted} demonstration vegetable listings with current dates and market rates.", "success")
    except Exception as e:
        flash(f"Error refreshing sample data: {e}", "danger")
    return redirect(url_for('admin_dashboard'))

@app.route('/admin/verify-user/<int:user_id>', methods=['POST'])
@login_required
@admin_required
def admin_verify_user(user_id):
    ok, msg = admin_toggle_user_verification(user_id)
    if ok:
        flash(f"✓ {msg}", "success")
        log_activity("Admin User Verification Toggle", f"Admin changed verification status for user #{user_id}")
    else:
        flash(f"⚠️ {msg}", "danger")
    return redirect(url_for('admin_dashboard') + '#users')

@app.route('/admin/send-verification/<int:user_id>', methods=['POST'])
@login_required
@admin_required
def admin_send_verification(user_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, email FROM users WHERE id = ?", (user_id,))
    target = cursor.fetchone()
    conn.close()
    if not target:
        flash("User not found.", "danger")
        return redirect(url_for('admin_dashboard') + '#users')

    token = generate_user_email_verification_token(target['id'])
    if token:
        ok, send_msg = email_service.send_verification_email(
            user_email=target['email'],
            user_name=target['name'],
            token=token,
            base_url=request.host_url
        )
        flash(f"✉️ Verification dispatch triggered for {target['name']} ({target['email']}): {send_msg}", "info")
    else:
        flash("Failed to generate token.", "danger")
    return redirect(url_for('admin_dashboard') + '#users')

@app.route('/admin/test-smtp', methods=['POST'])
@login_required
@admin_required
def admin_test_smtp():
    recipient = request.form.get('recipient_email', '').strip()
    is_ajax = request.headers.get('X-Requested-With') == 'XMLHttpRequest' or request.form.get('is_ajax') == '1'
    if not recipient:
        recipient = g.user.get('email', 'admin@farmfresh.org')
    ok, send_msg = email_service.test_smtp_connection(recipient, base_url=request.host_url)
    if is_ajax:
        return jsonify({
            'success': ok,
            'message': send_msg,
            'recipient': recipient
        })
    if ok:
        flash(f"🧪 SMTP Diagnostic: {send_msg}", "success")
    else:
        flash(f"⚠️ SMTP Diagnostic Failed: {send_msg}", "warning")
    return redirect(url_for('admin_dashboard') + '#smtp')

@app.route('/admin/smtp/save-config', methods=['POST'])
@login_required
@admin_required
def admin_save_smtp_config():
    server = request.form.get('smtp_server', 'smtp.gmail.com').strip()
    port = request.form.get('smtp_port', '587').strip()
    username = request.form.get('smtp_username', '').strip()
    password = request.form.get('smtp_password', '').strip()
    use_tls = request.form.get('smtp_use_tls', '1') in ('1', 'true', 'yes')
    sender_name = request.form.get('smtp_sender_name', 'FarmFresh Rescue Admin').strip()
    http_email_api_key = request.form.get('http_email_api_key', '').strip()
    email_provider = request.form.get('email_provider', 'auto').strip()
    http_sender_email = request.form.get('http_sender_email', '').strip()
    
    try:
        port_num = int(port)
    except ValueError:
        port_num = 587
        
    ok, msg = email_service.save_smtp_config(
        server=server,
        port=port_num,
        username=username,
        password=password if password != '' else None,
        use_tls=use_tls,
        sender_name=sender_name,
        http_email_api_key=http_email_api_key if http_email_api_key != '' else None,
        email_provider=email_provider,
        http_sender_email=http_sender_email
    )
    if ok:
        flash("✓ SMTP Configuration settings saved successfully!", "success")
    else:
        flash(f"⚠️ Error saving SMTP settings: {msg}", "danger")
    return redirect(url_for('admin_dashboard') + '#smtp')

@app.route('/admin/email-broadcast/send', methods=['POST'])
@login_required
@admin_required
def admin_send_email_broadcast():
    audience = request.form.get('target_audience', 'both').strip().lower()
    subject = request.form.get('subject', '').strip()
    html_content = request.form.get('html_content', '').strip()
    plain_message = request.form.get('plain_message', '').strip()
    email_theme = request.form.get('email_theme', 'auto').strip().lower()
    headline = request.form.get('headline', '').strip()
    cta_text = request.form.get('cta_text', '').strip()
    cta_url = request.form.get('cta_url', '').strip()
    single_email = request.form.get('single_email', '').strip()
    is_ajax = request.headers.get('X-Requested-With') == 'XMLHttpRequest' or request.form.get('is_ajax') == '1'

    if not subject or (not html_content and not plain_message):
        if is_ajax:
            return jsonify({'success': False, 'message': 'Subject and message content are required.'}), 400
        flash("Subject and message content are required.", "danger")
        return redirect(url_for('admin_dashboard') + '#smtp')

    if audience == 'single' and (not single_email or '@' not in single_email):
        if is_ajax:
            return jsonify({'success': False, 'message': 'Please enter or pick a valid recipient email address.'}), 400
        flash("Please enter or pick a valid recipient email address.", "danger")
        return redirect(url_for('admin_dashboard') + '#smtp')

    res = email_service.send_broadcast_communication(
        target_audience=audience,
        subject=subject,
        html_content=html_content,
        single_email=single_email,
        base_url=request.host_url,
        plain_message=plain_message,
        email_theme=email_theme,
        headline=headline,
        cta_text=cta_text,
        cta_url=cta_url
    )
    ok = res[0]
    msg = res[1]
    sent_count = res[2]
    fail_count = res[3]
    dispatch_details = res[4] if len(res) > 4 else []

    if is_ajax:
        return jsonify({
            'success': ok,
            'message': msg,
            'sent_count': sent_count,
            'fail_count': fail_count,
            'details': dispatch_details,
            'subject': subject,
            'audience': audience
        })

    if ok:
        flash(f"📢 {msg}", "success")
    else:
        flash(f"⚠️ Broadcast dispatch failed: {msg}", "danger")

    return redirect(url_for('admin_dashboard') + '#smtp')

@app.route('/api/admin/email-preview', methods=['POST'])
@login_required
@admin_required
def api_admin_email_preview():
    """Return live attractive HTML preview of custom admin message for Buyer / Seller."""
    data = request.get_json(silent=True) or {}
    html_out = email_service.build_attractive_custom_email_html(
        message_text=data.get('plain_message', ''),
        subject=data.get('subject', 'FarmFresh Rescue Update'),
        headline=data.get('headline', ''),
        recipient_name=data.get('recipient_name', 'Valued Buyer / Seller'),
        recipient_role=data.get('recipient_role', 'both'),
        theme=data.get('email_theme', 'auto'),
        cta_text=data.get('cta_text', ''),
        cta_url=data.get('cta_url', ''),
        base_url=request.host_url
    )
    return jsonify({'success': True, 'html': html_out}), 200

@app.route('/admin/emails/preview/<int:email_id>')
@login_required
@admin_required
def admin_preview_sent_email(email_id):
    email_data = email_service.get_sent_email_detail(email_id)
    if not email_data:
        return jsonify({'success': False, 'message': 'Email record not found.'}), 404
    return jsonify({'success': True, 'email': email_data})

@app.route('/admin/announcements/create', methods=['POST'])
@login_required
@admin_required
def admin_create_announcement():
    title = request.form.get('title', '').strip()
    message = request.form.get('message', '').strip()
    category = request.form.get('category', 'General').strip()
    severity = request.form.get('severity', 'Info').strip()
    target_role = request.form.get('target_role', 'all').strip().lower()
    target_district = request.form.get('target_district', 'All Tamil Nadu').strip()
    action_link = request.form.get('action_link', '').strip() or None
    action_text = request.form.get('action_text', '').strip() or None
    expires_days = request.form.get('expires_days', '7').strip()
    
    try:
        expires_days = int(expires_days)
    except ValueError:
        expires_days = 7

    if not title or not message:
        flash("Announcement title and message are required.", "danger")
        return redirect(url_for('admin_dashboard') + '#broadcasts')

    ok, msg, ann_id = create_broadcast_announcement(
        title=title,
        message=message,
        category=category,
        severity=severity,
        target_role=target_role,
        target_district=target_district,
        action_link=action_link,
        action_text=action_text,
        expires_days=expires_days,
        created_by=g.user.get('id')
    )

    if ok:
        flash(f"📢 Broadcast Announcement #{ann_id} successfully published!", "success")
        log_activity("Broadcast Created", f"Admin published broadcast: '{title}' ({category} / {severity})")
    else:
        flash(f"Error publishing broadcast: {msg}", "danger")
    return redirect(url_for('admin_dashboard') + '#broadcasts')

@app.route('/admin/announcements/toggle/<int:announcement_id>', methods=['POST'])
@login_required
@admin_required
def admin_toggle_announcement(announcement_id):
    ok, msg = toggle_broadcast_announcement_status(announcement_id)
    if ok:
        flash(f"📢 {msg}", "info")
        log_activity("Broadcast Status Toggled", f"Admin toggled status for announcement #{announcement_id}")
    else:
        flash(f"Error: {msg}", "danger")
    return redirect(url_for('admin_dashboard') + '#broadcasts')

@app.route('/admin/announcements/delete/<int:announcement_id>', methods=['POST'])
@login_required
@admin_required
def admin_delete_announcement(announcement_id):
    ok, msg = delete_broadcast_announcement(announcement_id)
    if ok:
        flash(f"🗑️ {msg}", "info")
        log_activity("Broadcast Deleted", f"Admin deleted announcement #{announcement_id}")
    else:
        flash(f"Error: {msg}", "danger")
    return redirect(url_for('admin_dashboard') + '#broadcasts')

# Convenience routes for direct navigation
@app.route('/my-orders')
@app.route('/my-enquiries')
def my_orders_enquiries():
    if not g.user:
        return redirect(url_for('login', next=request.path))
    user_role = g.user['role'] if 'role' in g.user.keys() else None
    if user_role == 'farmer':
        return redirect(url_for('farmer_dashboard') + '#enquiriesTable')
    elif user_role == 'buyer':
        return redirect(url_for('buyer_dashboard') + '#ordersTable')
    elif user_role == 'admin':
        return redirect(url_for('admin_dashboard') + '#enquiries-section')
    return redirect(url_for('index'))

@app.route('/add-listing')
def add_listing_redirect():
    return redirect(url_for('add_listing'))

# ==========================================
# Real-Time Payments & Checkout Workflows
# ==========================================

@app.route('/checkout/<int:order_id>')
@login_required
def checkout_order(order_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.crop_name, l.category, l.unit, l.price_per_unit, l.photo,
               l.village_town, l.district, l.harvest_date, l.farmer_name, l.farmer_id,
               l.quantity as listing_qty
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (order_id,))
    order = cursor.fetchone()
    conn.close()

    if not order:
        flash("Order not found.", "danger")
        return redirect(url_for('buyer_dashboard'))

    # Security check: only buyer or admin can checkout
    if g.user['role'] != 'admin' and order['buyer_id'] != g.user['id']:
        flash("Unauthorized access to checkout.", "danger")
        return redirect(url_for('buyer_dashboard'))

    # Prevent duplicate checkout on already paid orders
    if order['payment_status'] == 'Paid':
        flash("This order has already been paid! Showing your official invoice.", "info")
        return redirect(url_for('view_invoice', order_id=order_id))

    available_stock = get_available_stock(order['listing_id'])
    subtotal = float(order['total_price'] or (order['requested_quantity'] * order['price_per_unit']))
    delivery_mode = 'delivery' if order['delivery_preference'] and 'Delivery' in order['delivery_preference'] else 'pickup'
    delivery_charges = float(order['delivery_charges'] or (60.0 if delivery_mode == 'delivery' else 0.0))
    total_amount = subtotal + delivery_charges

    return render_template(
        'checkout.html',
        order=order,
        listing=order,
        available_stock=available_stock,
        subtotal=subtotal,
        delivery_charges=delivery_charges,
        delivery_mode=delivery_mode,
        total_amount=total_amount,
        razorpay_key_id=get_razorpay_key_id(),
        razorpay_mode=get_razorpay_mode()
    )

@app.route('/checkout/rescue/<int:product_id>', methods=['GET', 'POST'])
@login_required
@role_required(['buyer', 'admin'])
def checkout_rescue_product(product_id):
    """Ensure a Rescue Market product has a linked listing and proceed straight to Razorpay checkout."""
    listing_id = ensure_listing_for_rescue_product(product_id)
    if not listing_id:
        flash("This rescue product could not be prepared for checkout.", "danger")
        return redirect(url_for('browse_rescue_products'))
    qty = request.values.get('quantity')
    if qty:
        return redirect(url_for('checkout_direct', listing_id=listing_id, quantity=qty))
    return redirect(url_for('checkout_direct', listing_id=listing_id))

@app.route('/checkout/direct/<int:listing_id>', methods=['GET', 'POST'])
@login_required
@role_required(['buyer', 'admin'])
def checkout_direct(listing_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    listing = cursor.fetchone()
    if not listing:
        conn.close()
        flash("Produce listing not found.", "danger")
        return redirect(url_for('browse_listings'))

    available_stock = get_available_stock(listing_id)
    if available_stock <= 0:
        conn.close()
        flash("This produce is currently sold out.", "warning")
        return redirect(url_for('listing_detail', listing_id=listing_id))

    qty = float(request.values.get('quantity') or min(50.0, available_stock))
    if qty > available_stock:
        qty = available_stock

    subtotal = qty * float(listing['price_per_unit'])
    delivery_pref = request.values.get('delivery_preference', 'Agri-Logistics Delivery')
    delivery_charges = 60.0 if 'Delivery' in delivery_pref else 0.0
    delivery_addr = request.values.get('delivery_address', g.user['location'] or '')

    cursor.execute("""
        INSERT INTO enquiries (
            listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
            offered_price, requested_quantity, delivery_preference,
            total_price, delivery_charges, delivery_address, message,
            status, payment_status, payment_method
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 'Unpaid', 'Online')
    """, (
        listing['id'], g.user['id'], g.user['name'], g.user['phone'], g.user['email'],
        listing['price_per_unit'], qty, delivery_pref,
        subtotal, delivery_charges, delivery_addr,
        f"Direct purchase initiated for {qty} {listing['unit']} of {listing['crop_name']}."
    ))
    order_id = cursor.lastrowid
    conn.commit()
    conn.close()

    return redirect(url_for('checkout_order', order_id=order_id))

# ==========================================
# Razorpay Standard Checkout & Payment Endpoints
# ==========================================

@app.route('/api/create-order', methods=['POST'])
@app.route('/api/payment/create-order', methods=['POST'])
def api_create_payment_order():
    data = request.get_json() or {}
    order_id = data.get('order_id')
    amount_param = data.get('amount')
    amount_paise_param = data.get('amount_paise')
    currency = data.get('currency', 'INR')
    receipt = data.get('receipt')

    # 1. Standalone Direct Order Creation (Amount specified in request)
    if amount_param is not None or amount_paise_param is not None:
        if amount_paise_param is not None:
            try:
                paise = int(amount_paise_param)
            except (ValueError, TypeError):
                return jsonify({'success': False, 'error': 'Invalid amount_paise'}), 400
        else:
            try:
                paise = int(amount_param)
            except (ValueError, TypeError):
                return jsonify({'success': False, 'error': 'Invalid amount'}), 400

        if paise < 100:
            return jsonify({'success': False, 'error': 'Minimum order amount is 100 paise (₹1.00)'}), 400

        rzp_res = create_razorpay_order(
            amount_paise=paise,
            receipt_id=receipt,
            currency=currency,
            notes=data.get('notes', {})
        )
        if not rzp_res['success']:
            status_code = rzp_res.get('status_code', 500)
            return jsonify({'success': False, 'error': rzp_res.get('error', 'Order creation failed')}), status_code

        return jsonify({
            'success': True,
            'order_id': rzp_res['order_id'],
            'amount': rzp_res['amount'],
            'currency': rzp_res['currency'],
            'key_id': rzp_res['key_id']
        }), 200

    # 2. Marketplace Order Checkout Flow (order_id specified)
    if not order_id:
        return jsonify({'success': False, 'error': 'Missing order_id or amount'}), 400

    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.price_per_unit, l.farmer_id, l.quantity as listing_qty, l.crop_name
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (order_id,))
    order = cursor.fetchone()

    if not order:
        conn.close()
        return jsonify({'success': False, 'error': 'Order not found'}), 404

    if g.user['role'] != 'admin' and order['buyer_id'] != g.user['id']:
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    if order['payment_status'] == 'Paid':
        conn.close()
        return jsonify({
            'success': False,
            'error': 'This order is already paid.',
            'redirect_url': url_for('view_invoice', order_id=order_id)
        }), 400

    avail = get_available_stock(order['listing_id'])
    req_qty = float(data.get('quantity') or order['requested_quantity'])
    if req_qty <= 0:
        conn.close()
        return jsonify({'success': False, 'error': 'Order quantity must be greater than zero'}), 400
    if req_qty > avail:
        conn.close()
        return jsonify({'success': False, 'error': f"Only {avail:.1f} kg available in stock"}), 400

    delivery_charges = float(data.get('delivery_charges', order['delivery_charges'] or 0))
    delivery_address = (data.get('delivery_address') or order['delivery_address'] or '').strip()
    delivery_mode = (data.get('delivery_mode') or ('delivery' if delivery_charges > 0 else 'pickup')).strip().lower()
    delivery_pref = 'Agri-Logistics Delivery' if delivery_mode == 'delivery' or delivery_charges > 0 else 'Direct Farmgate Pickup'

    # Recompute subtotal if quantity was adjusted on checkout, otherwise preserve negotiated total_price
    if data.get('quantity') is not None:
        subtotal = round(req_qty * float(order['price_per_unit']), 2)
    else:
        subtotal = float(order['total_price'] or (req_qty * float(order['price_per_unit'])))
    total_amount = round(subtotal + delivery_charges, 2)

    if total_amount < 1.0:
        conn.close()
        return jsonify({'success': False, 'error': 'Minimum order amount is 100 paise (₹1.00)'}), 400

    # Sync updated delivery details, quantity & totals onto enquiries before creating Razorpay order
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute("""
        UPDATE enquiries
        SET requested_quantity = ?,
            total_price = ?,
            delivery_charges = ?,
            delivery_address = ?,
            delivery_preference = ?,
            payment_method = 'Online',
            updated_at = ?
        WHERE id = ?
    """, (req_qty, subtotal, delivery_charges, delivery_address, delivery_pref, now_str, order_id))
    conn.commit()
    conn.close()

    rzp_res = create_razorpay_order(
        amount_in_rupees=total_amount,
        receipt_id=f"rec_ord_{order_id}_{int(datetime.now().timestamp())}",
        notes={
            'order_id': str(order_id),
            'buyer_id': str(order['buyer_id']),
            'crop': str(order['crop_name'])[:60]
        }
    )

    if not rzp_res['success']:
        status_code = rzp_res.get('status_code', 500)
        return jsonify({'success': False, 'error': rzp_res.get('error', 'Order creation failed')}), status_code

    rec_res = create_payment_record(
        order_id=order['id'],
        listing_id=order['listing_id'],
        buyer_id=order['buyer_id'],
        farmer_id=order['farmer_id'],
        amount=total_amount,
        subtotal=subtotal,
        delivery_charges=delivery_charges,
        payment_method='Online',
        razorpay_order_id=rzp_res['order_id']
    )

    return jsonify({
        'success': True,
        'order_id': rzp_res['order_id'],
        'razorpay_order_id': rzp_res['order_id'],
        'key_id': rzp_res['key_id'],
        'amount': rzp_res['amount'],
        'amount_rupees': total_amount,
        'currency': rzp_res['currency'],
        'transaction_id': rec_res.get('transaction_id'),
        'mode': rzp_res.get('mode', get_razorpay_mode()),
        'is_mock': rzp_res.get('is_mock', False),
        'mock_reason': rzp_res.get('mock_reason')
    }), 200

def _dispatch_order_purchase_emails(order_id, payment_method, payment_ref=''):
    """Send rich purchase confirmation message to Buyer & new sale message to Seller."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT e.*, l.crop_name, l.unit, l.farmer_id, l.farmer_name, l.farmer_phone,
                   f.email AS farmer_email, b.email AS buyer_user_email
            FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            LEFT JOIN users f ON l.farmer_id = f.id
            LEFT JOIN users b ON e.buyer_id = b.id
            WHERE e.id = ?
        """, (order_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return
        total_amt = float(row['total_price'] or 0) + float(row['delivery_charges'] or 0)
        email_service.send_product_purchased_emails(
            buyer_email=row['buyer_email'] or row['buyer_user_email'] or '',
            buyer_name=row['buyer_name'] or 'Buyer',
            farmer_email=row['farmer_email'] or '',
            farmer_name=row['farmer_name'] or 'Farmer',
            order_id=order_id,
            crop_name=row['crop_name'],
            quantity=float(row['requested_quantity'] or 0),
            unit=row['unit'] or 'kg',
            total_amount=total_amt,
            payment_method=payment_method,
            payment_ref=payment_ref,
            delivery_address=row['delivery_address'] or row['delivery_preference'] or '',
            buyer_phone=row['buyer_phone'] or '',
            farmer_phone=row['farmer_phone'] or '',
            base_url=request.host_url
        )
    except Exception as pe_err:
        print(f"[Order Purchase Email Notice] {pe_err}")

@app.route('/api/verify-payment', methods=['POST'])
@app.route('/api/payment/verify', methods=['POST'])
def api_verify_payment():
    data = request.get_json() or {}
    order_id = data.get('order_id')
    transaction_id = data.get('transaction_id')
    rzp_order_id = data.get('razorpay_order_id') or data.get('order_id')
    rzp_payment_id = data.get('razorpay_payment_id') or data.get('payment_id')
    rzp_signature = data.get('razorpay_signature') or data.get('signature')
    method = data.get('payment_method', 'Razorpay Online')

    # Missing fields validation
    if not rzp_order_id or not rzp_payment_id or not rzp_signature:
        return jsonify({
            'success': False,
            'error': 'Missing required payment fields: razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.'
        }), 400

    # Signature verification using HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
    is_valid, reason = verify_razorpay_signature(rzp_order_id, rzp_payment_id, rzp_signature)
    if not is_valid:
        return jsonify({
            'success': False,
            'error': f"Signature verification failed: {reason}"
        }), 400

    # Enrich payment channel label from Razorpay API when a live/test Razorpay payment ID is used
    if method == 'Razorpay Online':
        rzp_payment_obj = fetch_razorpay_payment(rzp_payment_id)
        if rzp_payment_obj:
            method = format_razorpay_method_label(rzp_payment_obj, fallback='Razorpay Online')

    # If linked to a marketplace order, update payment record in DB
    txn_or_err = transaction_id or rzp_order_id
    if order_id or transaction_id:
        success, txn_res = confirm_payment_record(
            transaction_id=transaction_id or rzp_order_id,
            razorpay_payment_id=rzp_payment_id,
            razorpay_signature=rzp_signature,
            payment_method=method,
            razorpay_order_id=rzp_order_id,
            order_id=order_id
        )
        if not success:
            return jsonify({
                'success': False,
                'error': f"Payment verified by gateway but failed to record order settlement: {txn_res}"
            }), 400

        txn_or_err = txn_res
        if order_id:
            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("""
                SELECT e.*, l.crop_name, l.farmer_id
                FROM enquiries e JOIN listings l ON e.listing_id = l.id
                WHERE e.id = ?
            """, (order_id,))
            ord_info = cursor.fetchone()
            conn.close()

            if ord_info:
                create_notification(
                    user_id=ord_info['farmer_id'],
                    title="💰 Payment Confirmed for Your Produce!",
                    message=f"Buyer {ord_info['buyer_name']} has completed payment ({method}) for {ord_info['requested_quantity']} kg of {ord_info['crop_name']}. Please pack for handover.",
                    notif_type='order',
                    link=url_for('farmer_dashboard')
                )
                create_notification(
                    user_id=ord_info['buyer_id'],
                    title="✓ Payment Successful & Order Confirmed",
                    message=f"Your payment via {method} for {ord_info['requested_quantity']} kg of {ord_info['crop_name']} has been cleared. Invoice #{txn_or_err} generated.",
                    notif_type='order',
                    link=url_for('view_invoice', order_id=order_id)
                )
                _dispatch_order_purchase_emails(order_id, method, payment_ref=rzp_payment_id)

    return jsonify({
        'success': True,
        'message': 'Payment verified successfully',
        'payment_method': method,
        'razorpay_payment_id': rzp_payment_id,
        'razorpay_order_id': rzp_order_id,
        'transaction_id': txn_or_err,
        'redirect_url': url_for('view_invoice', order_id=order_id) if order_id else None
    }), 200

@app.route('/api/payment/failed', methods=['POST'])
def api_record_payment_failed():
    """Record a failed Razorpay checkout attempt so admin analytics & buyer status stay accurate."""
    data = request.get_json(silent=True) or {}
    order_id = data.get('order_id')
    transaction_id = data.get('transaction_id')
    rzp_order_id = data.get('razorpay_order_id')
    reason = (data.get('reason') or 'Payment failed or declined at Razorpay gateway').strip()

    ok, msg = mark_payment_failed(
        transaction_id=transaction_id,
        razorpay_order_id=rzp_order_id,
        order_id=order_id,
        reason=reason
    )
    return jsonify({'success': ok, 'message': msg}), 200 if ok else 400

@app.route('/api/razorpay/webhook', methods=['POST'])
def api_razorpay_webhook():
    """
    Razorpay Server-to-Server Webhook Endpoint.
    Configure in Razorpay Dashboard -> Webhooks -> https://<your-domain>/api/razorpay/webhook
    Handles payment.captured and payment.failed idempotently.
    """
    raw_body = request.get_data()
    signature = request.headers.get('X-Razorpay-Signature', '')

    if not verify_webhook_signature(raw_body, signature):
        return jsonify({'success': False, 'error': 'Invalid webhook signature'}), 400

    try:
        event_data = json.loads(raw_body.decode('utf-8'))
    except Exception:
        return jsonify({'success': False, 'error': 'Invalid JSON payload'}), 400

    event_type = event_data.get('event', '')
    payment_entity = (event_data.get('payload') or {}).get('payment', {}).get('entity', {})
    rzp_order_id = payment_entity.get('order_id')
    rzp_payment_id = payment_entity.get('id')
    notes = payment_entity.get('notes') or {}
    note_order_id = notes.get('order_id')

    if event_type in ('payment.captured', 'order.paid') and rzp_order_id:
        method_label = format_razorpay_method_label(payment_entity, fallback='Razorpay Online')
        ok, txn_id = confirm_payment_record(
            transaction_id=rzp_order_id,
            razorpay_payment_id=rzp_payment_id,
            payment_method=method_label,
            razorpay_order_id=rzp_order_id,
            order_id=int(note_order_id) if str(note_order_id).isdigit() else None
        )
        return jsonify({'success': ok, 'event': event_type, 'transaction_id': txn_id}), 200

    if event_type == 'payment.failed' and rzp_order_id:
        err_desc = payment_entity.get('error_description') or payment_entity.get('error_reason') or 'Payment failed'
        ok, msg = mark_payment_failed(
            razorpay_order_id=rzp_order_id,
            order_id=int(note_order_id) if str(note_order_id).isdigit() else None,
            reason=err_desc
        )
        return jsonify({'success': ok, 'event': event_type, 'message': msg}), 200

    return jsonify({'success': True, 'event': event_type, 'ignored': True}), 200

@app.route('/api/payment/cod', methods=['POST'])
@login_required
def api_confirm_cod():
    data = request.get_json() or {}
    order_id = data.get('order_id')
    delivery_charges = float(data.get('delivery_charges', 0))
    delivery_address = data.get('delivery_address')

    if not order_id:
        return jsonify({'success': False, 'error': 'Missing order_id'}), 400

    req_qty = data.get('quantity')
    delivery_pref = 'Agri-Logistics Delivery' if delivery_charges > 0 else 'Direct Farmgate Pickup'
    conn = get_db()
    cursor = conn.cursor()
    if req_qty is not None:
        cursor.execute("""
            SELECT e.listing_id, l.price_per_unit
            FROM enquiries e JOIN listings l ON e.listing_id = l.id
            WHERE e.id = ?
        """, (order_id,))
        row = cursor.fetchone()
        if row:
            qty_val = float(req_qty)
            subtotal_val = round(qty_val * float(row['price_per_unit']), 2)
            cursor.execute("""
                UPDATE enquiries
                SET requested_quantity = ?, total_price = ?, delivery_charges = ?,
                    delivery_preference = ?, delivery_address = COALESCE(?, delivery_address)
                WHERE id = ?
            """, (qty_val, subtotal_val, delivery_charges, delivery_pref, delivery_address or None, order_id))
    elif delivery_address:
        cursor.execute("UPDATE enquiries SET delivery_address = ?, delivery_preference = ? WHERE id = ?", (delivery_address, delivery_pref, order_id))
    conn.commit()
    conn.close()

    success, txn_or_err = confirm_cod_order(order_id, delivery_charges)
    if not success:
        return jsonify({'success': False, 'error': txn_or_err}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.crop_name, l.farmer_id
        FROM enquiries e JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (order_id,))
    ord_info = cursor.fetchone()
    conn.close()

    if ord_info:
        create_notification(
            user_id=ord_info['farmer_id'],
            title="📦 New Cash on Delivery (COD) Order Placed",
            message=f"Buyer {ord_info['buyer_name']} has placed a COD order for {ord_info['requested_quantity']} kg of {ord_info['crop_name']}. Collect cash upon delivery.",
            notif_type='order',
            link=url_for('farmer_dashboard')
        )
        create_notification(
            user_id=ord_info['buyer_id'],
            title="✓ COD Order Confirmed",
            message=f"Your COD order for {ord_info['crop_name']} is confirmed. Pay cash upon physical handover.",
            notif_type='order',
            link=url_for('view_invoice', order_id=order_id)
        )
        _dispatch_order_purchase_emails(order_id, 'Cash on Delivery (COD)', payment_ref=txn_or_err)

    return jsonify({
        'success': True,
        'transaction_id': txn_or_err,
        'redirect_url': url_for('view_invoice', order_id=order_id)
    })

@app.route('/api/payment/qr/initiate', methods=['POST'])
@login_required
def api_initiate_qr_payment():
    """Initiate a Scan & Pay Razorpay UPI QR Code transaction for a marketplace order."""
    data = request.get_json(silent=True) or {}
    order_id = data.get('order_id')
    if not order_id:
        return jsonify({'success': False, 'error': 'Missing order_id'}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.price_per_unit, l.farmer_id, l.quantity as listing_qty, l.crop_name
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (order_id,))
    order = cursor.fetchone()

    if not order:
        conn.close()
        return jsonify({'success': False, 'error': 'Order not found'}), 404

    if g.user['role'] != 'admin' and order['buyer_id'] != g.user['id']:
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    if order['payment_status'] == 'Paid':
        conn.close()
        return jsonify({
            'success': False,
            'error': 'This order is already paid.',
            'redirect_url': url_for('view_invoice', order_id=order_id)
        }), 400

    avail = get_available_stock(order['listing_id'])
    req_qty = float(data.get('quantity') or order['requested_quantity'])
    if req_qty <= 0:
        conn.close()
        return jsonify({'success': False, 'error': 'Order quantity must be greater than zero'}), 400
    if req_qty > avail:
        conn.close()
        return jsonify({'success': False, 'error': f"Only {avail:.1f} kg available in stock"}), 400

    delivery_charges = float(data.get('delivery_charges', order['delivery_charges'] or 0))
    delivery_address = (data.get('delivery_address') or order['delivery_address'] or '').strip()
    delivery_mode = (data.get('delivery_mode') or ('delivery' if delivery_charges > 0 else 'pickup')).strip().lower()
    delivery_pref = 'Agri-Logistics Delivery' if delivery_mode == 'delivery' or delivery_charges > 0 else 'Direct Farmgate Pickup'

    if data.get('quantity') is not None:
        subtotal = round(req_qty * float(order['price_per_unit']), 2)
    else:
        subtotal = float(order['total_price'] or (req_qty * float(order['price_per_unit'])))
    total_amount = round(subtotal + delivery_charges, 2)

    if total_amount < 1.0:
        conn.close()
        return jsonify({'success': False, 'error': 'Minimum order amount is ₹1.00'}), 400

    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute("""
        UPDATE enquiries
        SET requested_quantity = ?,
            total_price = ?,
            delivery_charges = ?,
            delivery_address = ?,
            delivery_preference = ?,
            payment_method = 'Razorpay UPI QR',
            updated_at = ?
        WHERE id = ?
    """, (req_qty, subtotal, delivery_charges, delivery_address, delivery_pref, now_str, order_id))
    conn.commit()
    conn.close()

    qr_ref = f"QR-FFR-{order_id}-{int(datetime.now().timestamp())}"
    rec_res = create_payment_record(
        order_id=order['id'],
        listing_id=order['listing_id'],
        buyer_id=order['buyer_id'],
        farmer_id=order['farmer_id'],
        amount=total_amount,
        subtotal=subtotal,
        delivery_charges=delivery_charges,
        payment_method='Razorpay UPI QR',
        razorpay_order_id=qr_ref
    )

    if not rec_res.get('success'):
        return jsonify({'success': False, 'error': rec_res.get('error', 'Failed to initialize QR payment')}), 500

    return jsonify({
        'success': True,
        'order_id': order['id'],
        'transaction_id': rec_res['transaction_id'],
        'qr_reference': qr_ref,
        'amount': total_amount,
        'currency': 'INR',
        'crop_name': order['crop_name'],
        'merchant_name': 'FarmFresh Rescue',
        'qr_image_url': url_for('static', filename='images/farmfresh_razorpay_qr.png'),
        'expires_in_seconds': 300
    }), 200

@app.route('/api/payment/qr/confirm', methods=['POST'])
@login_required
def api_confirm_qr_payment():
    """Confirm a Scan & Pay Razorpay UPI QR transaction with buyer's UTR / Transaction Reference."""
    data = request.get_json(silent=True) or {}
    order_id = data.get('order_id')
    transaction_id = (data.get('transaction_id') or '').strip()
    qr_reference = (data.get('qr_reference') or '').strip()
    raw_utr = (data.get('utr_number') or '').strip()
    upi_app = (data.get('upi_app') or 'UPI App').strip()[:30]
    payer_upi = (data.get('payer_upi_id') or '').strip()[:80]

    if not order_id:
        return jsonify({'success': False, 'error': 'Missing order_id'}), 400

    clean_utr = re.sub(r'[^A-Za-z0-9]', '', raw_utr).upper()
    if len(clean_utr) < 6 or len(clean_utr) > 30:
        return jsonify({
            'success': False,
            'error': 'Please enter a valid UPI UTR / Transaction Reference ID (6 to 30 letters/digits, e.g. 12-digit UTR number from GPay, PhonePe, or Paytm).'
        }), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.crop_name, l.farmer_id
        FROM enquiries e JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (order_id,))
    ord_info = cursor.fetchone()
    if not ord_info:
        conn.close()
        return jsonify({'success': False, 'error': 'Order not found'}), 404

    if g.user['role'] != 'admin' and ord_info['buyer_id'] != g.user['id']:
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    # Prevent duplicate UTR reuse across different paid orders
    utr_payment_id = f"UTR-{clean_utr}"
    cursor.execute("""
        SELECT id, order_id FROM payments
        WHERE razorpay_payment_id = ? AND order_id != ? AND payment_status = 'Paid'
    """, (utr_payment_id, order_id))
    dup = cursor.fetchone()
    conn.close()
    if dup:
        return jsonify({
            'success': False,
            'error': f"UTR reference {clean_utr} has already been used for another paid order (#ORD-{dup['order_id']}). Please check your UPI app receipt."
        }), 400

    method_label = f"Razorpay UPI QR ({upi_app})"
    if payer_upi:
        method_label = f"Razorpay UPI QR ({upi_app} - {payer_upi})"

    success, txn_res = confirm_payment_record(
        transaction_id=transaction_id or qr_reference,
        razorpay_payment_id=utr_payment_id,
        razorpay_signature=f"qr_upi_verified_{clean_utr}",
        payment_method=method_label,
        razorpay_order_id=qr_reference or None,
        order_id=order_id
    )
    if not success:
        return jsonify({'success': False, 'error': f"Could not confirm QR transaction: {txn_res}"}), 400

    create_notification(
        user_id=ord_info['farmer_id'],
        title="📱 UPI QR Payment Received!",
        message=f"Buyer {ord_info['buyer_name']} paid via {method_label} (UTR: {clean_utr}) for {ord_info['requested_quantity']} kg of {ord_info['crop_name']}. Ready to pack!",
        notif_type='order',
        link=url_for('farmer_dashboard')
    )
    create_notification(
        user_id=ord_info['buyer_id'],
        title="✓ UPI QR Transaction Confirmed",
        message=f"Your Scan & Pay QR payment (UTR: {clean_utr}) for {ord_info['crop_name']} is confirmed. Invoice #{txn_res} generated.",
        notif_type='order',
        link=url_for('view_invoice', order_id=order_id)
    )
    _dispatch_order_purchase_emails(order_id, method_label, payment_ref=f"UTR-{clean_utr}")

    return jsonify({
        'success': True,
        'message': 'UPI QR transaction verified and confirmed!',
        'transaction_id': txn_res,
        'utr_number': clean_utr,
        'payment_method': method_label,
        'redirect_url': url_for('view_invoice', order_id=order_id)
    }), 200

@app.route('/order/<int:order_id>/invoice')
@login_required
def view_invoice(order_id):
    payment = get_payment_by_order_id(order_id)
    if not payment:
        flash("No invoice or payment record found for this order.", "warning")
        return redirect(url_for('buyer_dashboard'))

    if g.user['role'] != 'admin' and g.user['id'] not in (payment['buyer_id'], payment['farmer_id']):
        flash("Unauthorized invoice access.", "danger")
        return redirect(url_for('index'))

    return render_template('invoice.html', payment=payment)

@app.route('/api/payment/refund-request', methods=['POST'])
@login_required
def api_request_refund():
    data = request.get_json() or {}
    payment_id = data.get('payment_id')
    if not payment_id and data.get('order_id'):
        p_row = get_payment_by_order_id(data.get('order_id'))
        if p_row:
            payment_id = p_row['id']
    reason = data.get('reason', 'Quality deviation or delivery failure')

    if not payment_id:
        return jsonify({'success': False, 'error': 'Missing payment_id'}), 400

    success, msg = request_payment_refund(payment_id, g.user['id'], reason)
    if not success:
        return jsonify({'success': False, 'error': msg}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM users WHERE role = 'admin'")
    admins = cursor.fetchall()
    conn.close()
    for a in admins:
        create_notification(
            user_id=a['id'],
            title="⚠️ Refund Request Submitted",
            message=f"Buyer #{g.user['name']} has requested a refund for Payment #{payment_id}. Reason: {reason}",
            notif_type='alert',
            link=url_for('admin_dashboard') + '#payments-section'
        )

    return jsonify({'success': True, 'message': msg})

@app.route('/api/admin/refund/<int:payment_id>', methods=['POST'])
@login_required
@admin_required
def api_admin_process_refund(payment_id):
    if request.is_json:
        data = request.get_json(silent=True) or {}
    else:
        data = request.form or {}

    action = (data.get('decision') or data.get('action') or 'Approved').strip()
    if action.lower() in ['approve', 'approved']:
        decision = 'Approved'
    else:
        decision = 'Rejected'
    notes = data.get('notes', '')

    success, msg = process_admin_refund(payment_id, decision, notes)
    if not request.is_json:
        if success:
            flash(f"Refund {decision.lower()} successfully.", "success")
        else:
            flash(f"Error processing refund: {msg}", "danger")
        return redirect(url_for('admin_dashboard'))

    if not success:
        return jsonify({'success': False, 'error': msg}), 400

    return jsonify({'success': True, 'message': msg})

# ==========================================
# Live Market Prices & Interactive Map Routes
# ==========================================

@app.route('/market-prices')
def live_market_prices():
    crop_name = request.args.get('crop_name', '').strip()
    district = request.args.get('district', '').strip()
    prices = get_market_prices(crop_name=crop_name, district=district, limit=50)

    districts = sorted(list(set(TN_DISTRICT_COORDINATES.keys())))

    return render_template(
        'market_prices.html',
        market_prices=prices,
        districts=districts
    )

@app.route('/live-map')
def live_map_view():
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT l.id, l.farmer_id, l.crop_name, l.category, l.quantity, l.unit,
               l.price_per_unit, l.urgency_level, l.village_town, l.district,
               l.farmer_name
        FROM listings l
        WHERE l.status = 'Available'
        ORDER BY l.created_at DESC
        LIMIT 60
    """)
    listings = cursor.fetchall()

    farmer_markers = []
    for item in listings:
        f_dict = dict(item)
        lat, lng, _ = get_coordinates_for_location(item['village_town'], item['district'])
        f_dict['lat'] = lat
        f_dict['lng'] = lng
        farmer_markers.append(f_dict)

    cursor.execute("""
        SELECT u.id, u.name, u.role, u.location, u.district, u.user_type,
               (SELECT crop_name FROM buyer_requirements WHERE buyer_id = u.id AND status = 'Active' LIMIT 1) AS requirement_crop,
               (SELECT required_quantity || ' ' || unit FROM buyer_requirements WHERE buyer_id = u.id AND status = 'Active' LIMIT 1) AS requirement_qty
        FROM users u
        WHERE u.role = 'buyer' AND u.is_active = 1
        LIMIT 40
    """)
    buyers = cursor.fetchall()
    conn.close()

    buyer_markers = []
    for b in buyers:
        b_dict = dict(b)
        b_lat, b_lng, _ = get_coordinates_for_location(b['location'], b['district'])
        b_dict['lat'] = b_lat
        b_dict['lng'] = b_lng
        buyer_markers.append(b_dict)

    map_data = {
        'farmers': farmer_markers,
        'buyers': buyer_markers
    }

    districts = sorted(list(set(TN_DISTRICT_COORDINATES.keys())))

    return render_template(
        'live_map.html',
        map_data_json=json.dumps(map_data),
        districts=districts
    )

# ==========================================
# Farmer & Buyer Live Chat Routes
# ==========================================

@app.route('/chat')
@app.route('/chat/<int:recipient_id>')
@login_required
def chat_conversation(recipient_id=None):
    threads = get_user_chat_threads(g.user['id'])
    recipient = None

    if recipient_id:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, role, phone, email, location FROM users WHERE id = ?", (recipient_id,))
        recipient = cursor.fetchone()
        conn.close()

    order_id = request.args.get('order_id', type=int)
    listing_id = request.args.get('listing_id', type=int)

    return render_template(
        'chat.html',
        threads=threads,
        recipient=recipient,
        order_id=order_id,
        listing_id=listing_id
    )

@app.route('/api/chat/messages/<int:recipient_id>')
@login_required
def api_chat_messages(recipient_id):
    order_id = request.args.get('order_id', type=int)
    msgs = get_conversation_messages(g.user['id'], recipient_id, order_id=order_id, limit=60)
    msg_list = [dict(m) for m in msgs]
    return jsonify({'success': True, 'messages': msg_list})

@app.route('/api/chat/upload-image', methods=['POST'])
@login_required
def api_chat_upload_image():
    if 'photo' not in request.files:
        return jsonify({'success': False, 'error': 'No image file uploaded'}), 400
    file = request.files['photo']
    saved_filename = save_uploaded_image(file)
    if not saved_filename:
        return jsonify({'success': False, 'error': 'Invalid image format or size (must be under 3MB PNG, JPG, WEBP)'}), 400
    return jsonify({
        'success': True,
        'filename': saved_filename,
        'url': url_for('static', filename='uploads/' + saved_filename)
    })

@app.route('/api/chat/send', methods=['POST'])
@login_required
def api_chat_send():
    data = request.get_json() or {}
    receiver_id = data.get('receiver_id') or data.get('recipient_id')
    message = (data.get('message') or data.get('message_text') or '').strip()
    image_filename = data.get('image_filename')
    order_id = data.get('order_id')
    listing_id = data.get('listing_id')
    offer_price = data.get('offer_price')
    offer_qty = data.get('offer_quantity')

    if not receiver_id or (not message and not image_filename):
        return jsonify({'success': False, 'error': 'Missing receiver or message content'}), 400

    if not message and image_filename:
        message = '📷 Attached Produce Photo'

    res = save_chat_message(
        sender_id=g.user['id'],
        receiver_id=receiver_id,
        message=message,
        order_id=order_id,
        listing_id=listing_id,
        image_filename=image_filename,
        offer_price=offer_price,
        offer_quantity=offer_qty
    )

    if res['success']:
        create_notification(
            user_id=receiver_id,
            title=f"💬 New message from {g.user['name']}",
            message=message[:80] + ("..." if len(message) > 80 else ""),
            notif_type='info',
            link=url_for('chat_conversation', recipient_id=g.user['id'])
        )

    return jsonify(res)

# ==========================================
# Agro-Weather Alerts & Traceability QR
# ==========================================

@app.route('/weather-alerts')
def weather_alerts_view():
    alerts = get_weather_alerts()
    return render_template('weather_alerts.html', weather_alerts=alerts)

@app.route('/trace/<int:listing_id>', endpoint='trace_produce')
@app.route('/trace/<int:listing_id>', endpoint='trace_passport')
def trace_passport(listing_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT l.*, u.name as grower_name, u.phone as grower_phone, u.location as grower_loc
        FROM listings l
        JOIN users u ON l.farmer_id = u.id
        WHERE l.id = ?
    """, (listing_id,))
    listing = cursor.fetchone()
    conn.close()

    if not listing:
        flash("Traceability certificate not found.", "warning")
        return redirect(url_for('browse_listings'))

    return render_template('trace_passport.html', listing=listing)

@app.route('/qr/<int:listing_id>')
def generate_qr_code(listing_id):
    trace_url = url_for('trace_passport', listing_id=listing_id, _external=True)
    img_bytes = generate_qr_bytes(trace_url)
    return send_file(io.BytesIO(img_bytes), mimetype='image/png')

@app.route('/api/notifications/poll')
@login_required
def api_notifications_poll():
    unread_count = get_unread_notifications_count(g.user['id'])
    notifs = get_user_notifications(g.user['id'], limit=5)
    return jsonify({
        'unread_count': unread_count,
        'notifications': [dict(n) for n in notifs]
    })

@app.route('/api/order/<int:order_id>/status', methods=['POST'])
@login_required
def api_update_order_status(order_id):
    data = request.get_json() or {}
    new_status = data.get('status')
    note = data.get('note')

    if not new_status:
        return jsonify({'success': False, 'error': 'Missing status'}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT e.*, l.farmer_id, l.crop_name FROM enquiries e JOIN listings l ON e.listing_id = l.id WHERE e.id = ?", (order_id,))
    order = cursor.fetchone()
    conn.close()

    if not order:
        return jsonify({'success': False, 'error': 'Order not found'}), 404

    # Farmer or admin permission
    if g.user['role'] != 'admin' and order['farmer_id'] != g.user['id']:
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    success, msg = update_order_lifecycle(order_id, new_status, note=note)
    if not success:
        return jsonify({'success': False, 'error': msg}), 500

    # If status is delivered on COD, mark payment as Paid
    if new_status in ('Delivered', 'Completed'):
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("UPDATE payments SET payment_status = 'Paid', payout_status = 'Processing' WHERE order_id = ? AND payment_status = 'COD Pending'", (order_id,))
        conn.commit()
        conn.close()

    create_notification(
        user_id=order['buyer_id'],
        title=f"🚚 Order Status Updated: {new_status}",
        message=f"Your order for {order['requested_quantity']} kg of {order['crop_name']} is now: {new_status}.",
        notif_type='order',
        link=url_for('buyer_dashboard') + '#ordersTable'
    )

    return jsonify({'success': True, 'message': f"Order status updated to {new_status}"})

# ============================================================================
# SHARED RESCUE PRODUCTS MARKETPLACE ROUTES
# ============================================================================

@app.route('/rescue-products')
def browse_rescue_products():
    """
    Dedicated Shared Rescue Products Marketplace.
    Shows active rescue produce uploaded by farmers, visible to BOTH Farmers and Buyers.
    Supports search, category, location, price, quantity, and sorting.
    """
    category = request.args.get('category', 'All').strip()
    district = request.args.get('district', 'All').strip()
    quality = request.args.get('quality', 'All').strip()
    min_price = request.args.get('min_price', '').strip()
    max_price = request.args.get('max_price', '').strip()
    min_qty = request.args.get('min_qty', '').strip()
    search_q = request.args.get('q', '').strip()
    sort_by = request.args.get('sort', 'recent').strip()
    only_available = request.args.get('only_available', '1').strip()
    radius_km_str = request.args.get('radius_km', '').strip()
    lat_str = request.args.get('lat', '').strip()
    lng_str = request.args.get('lng', '').strip()
    try:
        radius_km = float(radius_km_str) if radius_km_str else 0.0
    except (ValueError, TypeError):
        radius_km = 0.0
    try:
        lat_param = float(lat_str) if lat_str else None
        lng_param = float(lng_str) if lng_str else None
    except (ValueError, TypeError):
        lat_param, lng_param = None, None
    has_gps = (lat_param is not None and lng_param is not None)

    filters = {
        'category': category,
        'district': 'All' if (radius_km > 0 or has_gps) else district,
        'quality_grade': quality,
        'min_price': min_price,
        'max_price': max_price,
        'min_qty': min_qty,
        'search_q': search_q,
        'only_available': (only_available in ('1', 'true', 'on', True))
    }

    products = get_shared_rescue_products(filters, sort_by=sort_by)
    # Keep selected district visible in template dropdown even when radius_km expanded SQL query
    filters['district'] = district

    # Always compute accurate distance from Live GPS, selected district, user profile, or Coimbatore hub
    if has_gps:
        nearest_d, _, _ = resolve_nearest_tn_district(lat_param, lng_param)
        user_lat, user_lng = lat_param, lng_param
        nearby_center_name = f"GPS • {nearest_d}"
    elif district and district != 'All':
        user_lat, user_lng, nearby_center_name = get_coordinates_for_location('', district)
    elif g.user and (g.user.get('district') or g.user.get('location')):
        user_lat, user_lng, nearby_center_name = get_coordinates_for_location(
            g.user.get('location') or '', g.user.get('district') or 'Coimbatore'
        )
    else:
        user_lat, user_lng, nearby_center_name = get_coordinates_for_location('', 'Coimbatore')

    filtered_products = []
    for p in products:
        f_lat, f_lng, _ = get_coordinates_for_location(p.get('farm_location') or '', p.get('district') or '')
        dist_info = calculate_haversine_distance(f_lat, f_lng, user_lat, user_lng)
        dkm = float(dist_info.get('distance_km', 0))
        p['distance_km'] = dkm
        p['transit_text'] = dist_info.get('transit_text', 'Same locality')
        if radius_km > 0 and dkm > radius_km:
            continue
        filtered_products.append(p)
    products = filtered_products

    if sort_by == 'nearest' or radius_km > 0 or has_gps:
        products.sort(key=lambda x: x.get('distance_km', 9999))

    return render_template(
        'rescue_products.html',
        products=products,
        filters=filters,
        sort_by=sort_by,
        radius_km_str=radius_km_str,
        nearby_center_name=nearby_center_name,
        lat_str=lat_str,
        lng_str=lng_str,
        has_gps=has_gps,
        districts=sorted(list(TN_DISTRICT_COORDINATES.keys()))
    )

@app.route('/rescue-product/<int:product_id>')
@app.route('/rescue-product/<int:product_id>', endpoint='view_rescue_product')
def rescue_product_detail(product_id):
    """Detailed view of a shared rescue product."""
    product = get_rescue_product_by_id(product_id)
    if not product:
        flash("Rescue product not found or has expired.", "warning")
        return redirect(url_for('browse_rescue_products'))

    # Calculate distance if user is logged in
    dist_info = None
    if g.user and g.user.get('location'):
        b_lat, b_lng, _ = get_coordinates_for_location(g.user['location'])
        f_lat, f_lng, _ = get_coordinates_for_location(product['farm_location'], product['district'])
        dist_info = calculate_haversine_distance(f_lat, f_lng, b_lat, b_lng)

    # Customer Reviews & Ratings for this Rescue Produce / Farmer
    product_reviews = get_product_reviews(product_id=product_id, crop_name=product['product_name'], farmer_id=product['farmer_id'])
    rating_summary = get_product_rating_summary(product_id=product_id, crop_name=product['product_name'], farmer_id=product['farmer_id'])
    is_eligible, already_reviewed, existing_review, review_context = False, False, None, {}
    if g.user and g.user.get('role') == 'buyer':
        is_eligible, already_reviewed, existing_review, review_context = is_buyer_eligible_for_product_review(
            buyer_id=g.user['id'],
            product_id=product_id,
            crop_name=product['product_name'],
            farmer_id=product['farmer_id']
        )

    return render_template(
        'rescue_product_detail.html',
        product=product,
        dist_info=dist_info,
        reviews=product_reviews,
        rating_summary=rating_summary,
        is_eligible_to_review=is_eligible,
        already_reviewed=already_reviewed,
        existing_review=existing_review,
        review_context=review_context,
        product_title=product['product_name'],
        product_farmer_id=product['farmer_id'],
        product_farmer_name=product['farmer_name'],
        product_thumb=product['photo']
    )

@app.route('/farmer/rescue-product/add', methods=['GET', 'POST'])
@login_required
@farmer_required
def add_rescue_product():
    """Farmer publishes a new rescue product into the shared marketplace."""
    if request.method == 'POST':
        product_name = request.form.get('product_name', '').strip()
        category = request.form.get('category', 'Vegetables').strip()
        quantity = request.form.get('quantity', '0').strip()
        original_price = request.form.get('original_price', '0').strip()
        rescue_price = request.form.get('rescue_price', '0').strip()
        quality_grade = request.form.get('quality_grade', 'Grade A').strip()
        harvest_date = request.form.get('harvest_date', datetime.now().strftime('%Y-%m-%d')).strip()
        expiry_date = request.form.get('expiry_date', '').strip() or None
        farm_location = request.form.get('farm_location', g.user.get('location') or 'Farmgate').strip()
        district = request.form.get('district', g.user.get('district') or 'Coimbatore').strip()
        pin_code = request.form.get('pin_code', g.user.get('pin_code') or '641001').strip()
        description = request.form.get('description', '').strip()
        whatsapp_number = request.form.get('whatsapp_number', g.user.get('phone') or '').strip()

        # Handle primary photo & additional photos
        photo_filename = None
        if 'photo' in request.files:
            file = request.files['photo']
            if file and file.filename and allowed_file(file.filename):
                fname = secure_filename(file.filename)
                unique_name = f"rescue_{int(datetime.now().timestamp())}_{fname}"
                file.save(os.path.join(app.config['UPLOAD_FOLDER'], unique_name))
                photo_filename = unique_name

        additional_photos = []
        if 'additional_photos' in request.files:
            for extra_file in request.files.getlist('additional_photos'):
                if extra_file and extra_file.filename and allowed_file(extra_file.filename):
                    f_sec = secure_filename(extra_file.filename)
                    u_sec = f"rescue_extra_{int(datetime.now().timestamp())}_{f_sec}"
                    extra_file.save(os.path.join(app.config['UPLOAD_FOLDER'], u_sec))
                    additional_photos.append(u_sec)

        if not photo_filename:
            photo_filename = resolve_crop_photo(product_name, category)

        ok, msg, pid = create_rescue_product(
            farmer_id=g.user['id'],
            product_name=product_name,
            category=category,
            quantity=quantity,
            original_price=original_price,
            rescue_price=rescue_price,
            harvest_date=harvest_date,
            farm_location=farm_location,
            district=district,
            pin_code=pin_code,
            description=description,
            quality_grade=quality_grade,
            expiry_date=expiry_date,
            photo=photo_filename,
            additional_photos=additional_photos,
            whatsapp_number=whatsapp_number
        )

        if not ok:
            flash(f"Failed to publish rescue product: {msg}", "danger")
            return render_template('add_rescue_product.html', form_data=request.form, districts=sorted(list(TN_DISTRICT_COORDINATES.keys())))

        # Notify Seller (In-App + Email) & Active Buyers of new Rescue Product on Sale
        create_notification(
            g.user['id'],
            f"🌱 Rescue Product Live for Sale: {product_name}",
            f"Your {quantity} kg of {product_name} at ₹{rescue_price}/kg is live on FarmFresh Rescue Market!",
            "success",
            url_for('rescue_product_detail', product_id=pid)
        )
        try:
            email_service.send_product_listed_for_sale_email(
                farmer_email=g.user.get('email', ''),
                farmer_name=g.user.get('name', 'Farmer'),
                crop_name=product_name,
                category=category,
                quantity=float(quantity or 0),
                unit='kg',
                price_per_unit=float(rescue_price or 0),
                district=district,
                product_url=request.host_url.rstrip('/') + url_for('rescue_product_detail', product_id=pid),
                is_rescue=True
            )
            conn_b = get_db()
            buyers = conn_b.cursor().execute(
                "SELECT id FROM users WHERE role = 'buyer' AND is_active = 1 ORDER BY CASE WHEN LOWER(COALESCE(district, '')) = LOWER(?) THEN 0 ELSE 1 END, id DESC LIMIT 10",
                (district,)
            ).fetchall()
            conn_b.close()
            for b in buyers:
                create_notification(
                    b['id'],
                    f"🔥 New Farm Product on Sale: {product_name}",
                    f"Farmer {g.user['name']} listed {quantity} kg of {product_name} in {district} at rescue price ₹{rescue_price}/kg!",
                    "alert",
                    url_for('rescue_product_detail', product_id=pid)
                )
        except Exception as rp_err:
            print(f"[Rescue Sale Notify Notice] {rp_err}")

        flash("🌱 Rescue product published for sale! Confirmation sent & nearby buyers have been notified.", "success")
        return redirect(url_for('rescue_product_detail', product_id=pid))

    return render_template('add_rescue_product.html', districts=sorted(list(TN_DISTRICT_COORDINATES.keys())))

@app.route('/farmer/rescue-product/edit/<int:product_id>', methods=['GET', 'POST'])
@login_required
@farmer_required
def edit_rescue_product(product_id):
    """Farmer edits their rescue product."""
    product = get_rescue_product_by_id(product_id)
    if not product or product['farmer_id'] != g.user['id']:
        flash("Product not found or unauthorized.", "danger")
        return redirect(url_for('farmer_dashboard') + '#rescueProductsSection')

    if request.method == 'POST':
        update_data = {
            'product_name': request.form.get('product_name', product['product_name']).strip(),
            'category': request.form.get('category', product['category']).strip(),
            'quantity': request.form.get('quantity', product['quantity']).strip(),
            'original_price': request.form.get('original_price', product['original_price']).strip(),
            'rescue_price': request.form.get('rescue_price', product['rescue_price']).strip(),
            'quality_grade': request.form.get('quality_grade', product['quality_grade']).strip(),
            'harvest_date': request.form.get('harvest_date', product['harvest_date']).strip(),
            'expiry_date': request.form.get('expiry_date', product['expiry_date']).strip() or None,
            'farm_location': request.form.get('farm_location', product['farm_location']).strip(),
            'district': request.form.get('district', product['district']).strip(),
            'description': request.form.get('description', product['description']).strip(),
            'status': request.form.get('status', product['status']).strip()
        }

        if 'photo' in request.files:
            file = request.files['photo']
            if file and file.filename and allowed_file(file.filename):
                fname = secure_filename(file.filename)
                unique_name = f"rescue_{int(datetime.now().timestamp())}_{fname}"
                file.save(os.path.join(app.config['UPLOAD_FOLDER'], unique_name))
                update_data['photo'] = unique_name

        ok, msg = update_rescue_product(product_id, g.user['id'], update_data)
        if not ok:
            flash(f"Update failed: {msg}", "danger")
        else:
            flash("✅ Rescue product updated successfully!", "success")
        return redirect(url_for('rescue_product_detail', product_id=product_id))

    return render_template('edit_rescue_product.html', product=product, districts=sorted(list(TN_DISTRICT_COORDINATES.keys())))

@app.route('/farmer/rescue-product/delete/<int:product_id>', methods=['POST'])
@login_required
@farmer_required
def remove_rescue_product(product_id):
    """Farmer removes product from active marketplace."""
    ok, msg = delete_rescue_product(product_id, g.user['id'])
    if ok:
        flash("Product removed from marketplace.", "info")
    else:
        flash(f"Could not remove product: {msg}", "danger")
    return redirect(url_for('farmer_dashboard') + '#rescueProductsSection')

# ============================================================================
# DIRECT MEET & SELL WORKFLOW ROUTES
# ============================================================================

@app.route('/find-sellers')
def find_sellers():
    """
    Section 1: Find Sellers (Buyer View).
    Displays verified farmers and direct farmgate produce available for in-person inspection and pickup.
    Supports full filtering by crop/farmer search, district, category, quantity range, price range, and sorting.
    """
    category = request.args.get('category', 'All').strip() or 'All'
    district = request.args.get('district', 'All').strip() or 'All'
    search_q = request.args.get('q', '').strip()
    min_qty = request.args.get('min_qty', '').strip()
    max_qty = request.args.get('max_qty', '').strip()
    min_price = request.args.get('min_price', '').strip()
    max_price = request.args.get('max_price', '').strip()
    sort_by = request.args.get('sort', 'recent').strip() or 'recent'

    base_filters = {
        'category': 'All',
        'district': district,
        'search_q': search_q,
        'min_qty': min_qty,
        'max_qty': max_qty,
        'min_price': min_price,
        'max_price': max_price,
    }
    all_matching_cat_free = get_shared_rescue_products(base_filters, sort_by=sort_by)
    category_counts = {}
    for p in all_matching_cat_free:
        c = p.get('category') or 'Other'
        category_counts[c] = category_counts.get(c, 0) + 1
    total_count = len(all_matching_cat_free)

    filters = {**base_filters, 'category': category}
    products = get_shared_rescue_products(filters, sort_by=sort_by)

    # Compute distance for logged in buyer
    if g.user and (g.user.get('location') or g.user.get('district')):
        b_lat, b_lng, _ = get_coordinates_for_location(g.user.get('location') or '', g.user.get('district'))
        if b_lat and b_lng:
            for p in products:
                f_lat, f_lng, _ = get_coordinates_for_location(p.get('farm_location') or '', p.get('district'))
                dist_info = calculate_haversine_distance(f_lat, f_lng, b_lat, b_lng)
                p['distance_km'] = dist_info['distance_km']
                p['transit_text'] = dist_info['transit_text']
            if sort_by == 'nearest':
                products.sort(key=lambda x: x.get('distance_km', 9999))

    return render_template(
        'find_sellers.html',
        products=products,
        filters=filters,
        sort_by=sort_by,
        category_counts=category_counts,
        total_count=total_count,
        districts=TN_DISTRICTS
    )

@app.route('/meetings/schedule/<int:product_id>', methods=['GET', 'POST'])
@login_required
def schedule_direct_meeting(product_id):
    """
    Section 3: Schedule Direct Meeting.
    Buyer proposes date, time, location, and quantity to inspect & buy face-to-face.
    """
    product = get_rescue_product_by_id(product_id)
    if not product:
        flash("Produce item not found.", "danger")
        return redirect(url_for('browse_rescue_products'))

    if g.user['role'] == 'farmer' and product['farmer_id'] == g.user['id']:
        flash("You cannot schedule a meeting with your own product.", "warning")
        return redirect(url_for('rescue_product_detail', product_id=product_id))

    if request.method == 'POST':
        required_qty = request.form.get('required_quantity', product['quantity'])
        proposed_date = request.form.get('proposed_date')
        proposed_time = request.form.get('proposed_time', '10:00 AM')
        meeting_location = request.form.get('meeting_location', product['farm_location'])
        buyer_notes = request.form.get('buyer_notes', '')

        ok, msg, mtg = create_direct_meeting(
            buyer_id=g.user['id'],
            product_id=product_id,
            required_quantity=required_qty,
            proposed_date=proposed_date,
            proposed_time=proposed_time,
            meeting_location=meeting_location,
            buyer_notes=buyer_notes
        )

        if not ok:
            flash(f"Could not schedule meeting: {msg}", "danger")
            return render_template('schedule_meeting.html', product=product, form_data=request.form)

        flash(f"🤝 Meeting request #{mtg['meeting_code']} sent to Farmer {mtg['farmer_name']}! You will be notified when accepted.", "success")
        return redirect(url_for('view_direct_meeting', meeting_id=mtg['id']))

    # Default to tomorrow 10:00 AM
    tomorrow_str = (datetime.now() + timedelta(days=1)).strftime('%Y-%m-%d')
    return render_template('schedule_meeting.html', product=product, default_date=tomorrow_str)

@app.route('/meetings')
@login_required
def list_direct_meetings():
    """
    Section 4: Meeting Management.
    Buyer Dashboard -> My Meetings / Farmer Dashboard -> Incoming & Upcoming Meetings.
    """
    status_filter = request.args.get('status', 'all').strip()
    role = g.user['role']
    if role == 'farmer':
        meetings = get_farmer_meetings(g.user['id'], status_filter=status_filter)
    else:
        meetings = get_buyer_meetings(g.user['id'], status_filter=status_filter)

    return render_template('meetings_list.html', meetings=meetings, current_filter=status_filter, role=role)

@app.route('/meeting/<int:meeting_id>')
@app.route('/meetings/<int:meeting_id>')
@login_required
def view_direct_meeting(meeting_id):
    """
    Complete meeting dashboard with Inspection, Negotiation, Direct Sale, and In-App Messaging.
    """
    meeting = get_meeting_by_id(meeting_id)
    if not meeting:
        flash("Meeting record not found.", "danger")
        return redirect(url_for('list_direct_meetings'))

    is_farmer = (meeting['farmer_id'] == g.user['id'])
    is_buyer = (meeting['buyer_id'] == g.user['id'])
    is_admin = (g.user['role'] == 'admin')
    if not (is_farmer or is_buyer or is_admin):
        flash("Unauthorized to access this meeting.", "danger")
        return redirect(url_for('index'))

    # Fetch chat messages for this meeting
    counterpart_id = meeting['farmer_id'] if is_buyer else meeting['buyer_id']
    messages = get_direct_chat_messages(g.user['id'], counterpart_id, meeting_id=meeting_id)

    # Fetch meeting rescheduling history and pending requests
    reschedule_history = get_meeting_reschedule_history(meeting_id)
    pending_reschedule = next((r for r in reschedule_history if r.get('status') == 'Pending'), None)

    return render_template(
        'meeting_detail.html',
        meeting=meeting,
        is_farmer=is_farmer,
        is_buyer=is_buyer,
        is_admin=is_admin,
        messages=messages,
        reschedule_history=reschedule_history,
        pending_reschedule=pending_reschedule
    )

@app.route('/api/meeting/<int:meeting_id>/respond', methods=['POST'])
@login_required
def api_respond_meeting(meeting_id):
    """Farmer accepts, rejects, or reschedules meeting request."""
    data = request.get_json(silent=True) or request.form
    action = data.get('action')
    notes = data.get('notes')
    reschedule_data = {
        'date': data.get('proposed_date'),
        'time': data.get('proposed_time'),
        'location': data.get('meeting_location')
    }

    ok, msg = respond_direct_meeting(
        meeting_id=meeting_id,
        user_id=g.user['id'],
        action=action,
        reschedule_data=reschedule_data,
        notes=notes
    )

    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    if ok:
        flash(f"Meeting status updated: {msg}", "success")
    else:
        flash(f"Action failed: {msg}", "danger")
    return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

@app.route('/meeting/<int:meeting_id>/inspect', methods=['GET', 'POST'])
@login_required
def inspect_product_meeting(meeting_id):
    """
    Section 5: Direct Product Inspection.
    Buyer records physical produce quality, actual weight, and condition at farmgate.
    """
    meeting = get_meeting_by_id(meeting_id)
    if not meeting:
        flash("Meeting not found.", "danger")
        return redirect(url_for('list_direct_meetings'))

    if request.method == 'POST':
        freshness = request.form.get('product_freshness', 'Good / Fresh')
        quality = request.form.get('product_quality', 'Grade A')
        actual_weight = request.form.get('actual_weight', meeting['required_quantity'])
        available_qty = request.form.get('available_quantity', meeting['current_stock_qty'] or meeting['required_quantity'])
        packaging = request.form.get('packaging_condition', 'Intact crates / boxes')
        status = request.form.get('status', 'Approved')
        buyer_notes = request.form.get('buyer_notes', '')
        farmer_notes = request.form.get('farmer_notes', '')

        ok, msg = record_direct_inspection(
            meeting_id=meeting_id,
            inspector_id=g.user['id'],
            freshness=freshness,
            quality=quality,
            actual_weight=actual_weight,
            available_qty=available_qty,
            packaging=packaging,
            status=status,
            buyer_notes=buyer_notes,
            farmer_notes=farmer_notes
        )

        if not ok:
            flash(f"Failed to record inspection: {msg}", "danger")
        else:
            flash("🔍 Product inspection recorded successfully!", "success")
        return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

    return render_template('inspect_meeting.html', meeting=meeting)

@app.route('/meeting/<int:meeting_id>/negotiate', methods=['GET', 'POST'])
@login_required
def negotiate_meeting_price(meeting_id):
    """
    Section 6: Direct Price Negotiation.
    Counterparties propose and agree on final price per kg and quantity.
    """
    meeting = get_meeting_by_id(meeting_id)
    if not meeting:
        flash("Meeting not found.", "danger")
        return redirect(url_for('list_direct_meetings'))

    if request.method == 'POST':
        farmer_initial = request.form.get('farmer_initial_price', meeting['original_rescue_price'] or 25.0)
        buyer_proposed = request.form.get('buyer_proposed_price', meeting['original_rescue_price'] or 25.0)
        counter_price = request.form.get('counter_price')
        final_price = request.form.get('final_agreed_price')
        final_qty = request.form.get('final_quantity', meeting['required_quantity'])
        notes = request.form.get('notes', '')

        ok, msg = record_direct_negotiation(
            meeting_id=meeting_id,
            user_id=g.user['id'],
            role=g.user['role'],
            farmer_initial_price=farmer_initial,
            buyer_proposed_price=buyer_proposed,
            counter_price=counter_price,
            counter_by=g.user['role'].capitalize(),
            final_agreed_price=final_price,
            final_quantity=final_qty,
            notes=notes
        )

        if not ok:
            flash(f"Negotiation update failed: {msg}", "danger")
        else:
            flash("💬 Price negotiation terms updated!", "success")
        return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

    return render_template('negotiate_meeting.html', meeting=meeting)

@app.route('/api/meeting/<int:meeting_id>/confirm-negotiation', methods=['POST'])
@login_required
def api_confirm_negotiation(meeting_id):
    """Confirm agreement to negotiated terms."""
    ok, msg = confirm_direct_negotiation_agreement(meeting_id, g.user['id'], g.user['role'])
    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)
    flash("✅ Agreement confirmed!", "success")
    return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

@app.route('/direct-sale/confirm/<int:meeting_id>', methods=['GET', 'POST'])
@login_required
def direct_sale_confirmation(meeting_id):
    """
    Section 7 & 8: Direct Sale Confirmation & Payment Recording.
    Records payment method (Cash, UPI, Bank Transfer) and independent confirmation.
    """
    meeting = get_meeting_by_id(meeting_id)
    if not meeting:
        flash("Meeting not found.", "danger")
        return redirect(url_for('list_direct_meetings'))

    if request.method == 'POST':
        payment_method = request.form.get('payment_method', 'Cash')
        payment_reference = request.form.get('payment_reference', '')
        payment_notes = request.form.get('payment_notes', '')

        ok, msg, sale_id = initiate_or_update_direct_sale(
            meeting_id=meeting_id,
            user_id=g.user['id'],
            role=g.user['role'],
            payment_method=payment_method,
            payment_reference=payment_reference,
            payment_notes=payment_notes
        )

        if not ok:
            flash(f"Sale recording failed: {msg}", "danger")
            return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

        flash("🧾 Direct sale terms recorded! Waiting for both parties to confirm completion.", "success")
        return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

    return render_template('direct_sale_confirm.html', meeting=meeting)

@app.route('/api/direct-sale/<int:sale_id>/confirm', methods=['POST'])
@login_required
def api_confirm_direct_sale(sale_id):
    """Confirm direct sale and finalize inventory reduction upon dual confirmation."""
    data = request.get_json(silent=True) or request.form
    payment_verified = (data.get('payment_verified') in ['1', True, 'true'])
    notes = data.get('notes')

    ok, msg = confirm_direct_sale_step(
        sale_id=sale_id,
        user_id=g.user['id'],
        role=g.user['role'],
        payment_verified=payment_verified,
        notes=notes
    )

    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    if ok:
        flash(f"Sale confirmation: {msg}", "success")
    else:
        flash(f"Confirmation failed: {msg}", "danger")

    sale = get_direct_sale_by_id(sale_id)
    if sale and sale['status'] == 'Completed':
        return redirect(url_for('view_direct_sale_receipt', sale_id=sale_id))
    return redirect(request.referrer or url_for('list_direct_meetings'))

@app.route('/direct-sale/<int:sale_id>/receipt')
@login_required
def view_direct_sale_receipt(sale_id):
    """
    Section 9: Direct Sale Receipt Generation.
    Clean, verifiable sale receipt with unique Receipt No, counterparty badges, and payment evidence.
    """
    sale = get_direct_sale_by_id(sale_id)
    if not sale:
        flash("Sale receipt not found.", "danger")
        return redirect(url_for('list_direct_meetings'))

    is_farmer = (sale['farmer_id'] == g.user['id'])
    is_buyer = (sale['buyer_id'] == g.user['id'])
    is_admin = (g.user['role'] == 'admin')
    if not (is_farmer or is_buyer or is_admin):
        flash("Unauthorized to access this sale receipt.", "danger")
        return redirect(url_for('index'))

    return render_template('direct_sale_receipt.html', sale=sale)

@app.route('/direct-messages/<int:other_user_id>', methods=['GET', 'POST'])
@login_required
def direct_messages_view(other_user_id):
    """
    Section 2: Direct Contact / In-App Messaging.
    Allows farmers and buyers to chat directly regarding quantity, price, and meeting details.
    """
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, role, phone, email, location FROM users WHERE id = ?", (other_user_id,))
    other_user = cursor.fetchone()
    conn.close()

    if not other_user:
        flash("User not found.", "warning")
        return redirect(url_for('index'))

    meeting_id = request.args.get('meeting_id')

    if request.method == 'POST':
        message_text = request.form.get('message', '').strip()
        if message_text:
            send_direct_chat_message(
                sender_id=g.user['id'],
                receiver_id=other_user_id,
                message=message_text,
                meeting_id=meeting_id
            )
        return redirect(url_for('direct_messages_view', other_user_id=other_user_id, meeting_id=meeting_id))

    messages = get_direct_chat_messages(g.user['id'], other_user_id, meeting_id=meeting_id)

    # Format WhatsApp URL with prefilled text
    wa_phone = other_user['phone'] or ''
    clean_phone = ''.join(c for c in wa_phone if c.isdigit())
    if len(clean_phone) == 10:
        clean_phone = f"91{clean_phone}"
    wa_msg = f"Hello {other_user['name']}, I am contacting you via FarmFresh Rescue regarding agricultural produce."
    wa_url = f"https://wa.me/{clean_phone}?text={urllib.parse.quote(wa_msg)}" if clean_phone else None

    return render_template(
        'direct_messages.html',
        other_user=dict(other_user),
        messages=messages,
        wa_url=wa_url,
        meeting_id=meeting_id
    )

@app.route('/api/direct-messages/<int:other_user_id>', methods=['GET', 'POST'])
@login_required
def api_direct_messages(other_user_id):
    """JSON API for real-time messaging."""
    meeting_id = request.args.get('meeting_id')
    if request.method == 'POST':
        data = request.get_json(silent=True) or request.form
        msg_text = (data.get('message') or '').strip()
        if not msg_text:
            return jsonify({'success': False, 'message': 'Message is required'}), 400
        ok, msg, mid = send_direct_chat_message(
            sender_id=g.user['id'],
            receiver_id=other_user_id,
            message=msg_text,
            meeting_id=meeting_id
        )
        return jsonify({'success': ok, 'message_id': mid})

    messages = get_direct_chat_messages(g.user['id'], other_user_id, meeting_id=meeting_id)
    return jsonify({'success': True, 'messages': messages})

# ==========================================
# Meeting Rescheduling Routes
# ==========================================

@app.route('/meetings/<int:meeting_id>/reschedule', methods=['POST'])
@app.route('/api/meetings/<int:meeting_id>/reschedule', methods=['POST'])
@login_required
def route_request_meeting_reschedule(meeting_id):
    """Buyer or Farmer submits a reschedule request for a meeting."""
    data = request.get_json(silent=True) or request.form
    proposed_date = (data.get('proposed_date') or data.get('reschedule_date') or '').strip()
    proposed_time = (data.get('proposed_time') or data.get('reschedule_time') or '').strip()
    reason = (data.get('reason') or data.get('reschedule_reason') or '').strip()
    proposed_location = (data.get('proposed_location') or data.get('reschedule_location') or '').strip()

    if not proposed_date or not proposed_time:
        msg = "Both proposed date and time are required to reschedule a meeting."
        if request.is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(msg, "warning")
        return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

    ok, msg, req_id = request_meeting_reschedule(
        meeting_id=meeting_id,
        requester_id=g.user['id'],
        requester_role=g.user['role'],
        proposed_date=proposed_date,
        proposed_time=proposed_time,
        reason=reason,
        proposed_location=proposed_location or None
    )

    if request.is_json:
        return jsonify({'success': ok, 'message': msg, 'request_id': req_id}), (200 if ok else 400)

    if ok:
        flash(f"📅 {msg}", "success")
    else:
        flash(f"⚠️ {msg}", "danger")
    return redirect(url_for('view_direct_meeting', meeting_id=meeting_id))

@app.route('/meetings/reschedule/<int:reschedule_id>/respond', methods=['POST'])
@app.route('/api/meetings/reschedule/<int:reschedule_id>/respond', methods=['POST'])
@login_required
def route_respond_meeting_reschedule(reschedule_id):
    """Counterparty accepts or rejects a reschedule request."""
    data = request.get_json(silent=True) or request.form
    action = (data.get('action') or '').strip().lower()
    notes = (data.get('notes') or data.get('response_notes') or '').strip()

    if action not in ('accept', 'reject'):
        msg = "Action must be 'accept' or 'reject'."
        if request.is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(msg, "warning")
        return redirect(url_for('list_direct_meetings'))

    ok, msg = respond_meeting_reschedule(
        reschedule_id=reschedule_id,
        responder_id=g.user['id'],
        responder_role=g.user['role'],
        action=action,
        response_notes=notes
    )

    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    if ok:
        flash(f"✓ {msg}", "success")
    else:
        flash(f"⚠️ {msg}", "danger")
    
    redirect_to = request.form.get('redirect_to')
    if redirect_to:
        return redirect(redirect_to)
    return redirect(url_for('list_direct_meetings'))

@app.route('/buyer/reschedule-requests')
@login_required
@buyer_required
def buyer_reschedule_requests_view():
    """List all reschedule requests for buyer."""
    requests = get_reschedule_requests_for_user(g.user['id'], 'buyer')
    return render_template('buyer_reschedules.html', reschedule_requests=requests)

@app.route('/farmer/reschedule-requests')
@login_required
@farmer_required
def farmer_reschedule_requests_view():
    """List all reschedule requests for farmer."""
    requests = get_reschedule_requests_for_user(g.user['id'], 'farmer')
    return render_template('farmer_reschedules.html', reschedule_requests=requests)

# ==========================================
# Seller Verification Routes
# ==========================================

@app.route('/farmer/verification', methods=['GET'])
@login_required
@farmer_required
def farmer_verification_view():
    """Farmer views verification status and documents."""
    verification = get_seller_verification_by_farmer_id(g.user['id'])
    return render_template('farmer_verification.html', verification=verification)

@app.route('/farmer/verification/submit', methods=['POST'])
@login_required
@farmer_required
def farmer_verification_submit():
    """Farmer submits identity/business verification details and uploads document."""
    seller_name = request.form.get('seller_name', '').strip() or g.user['name']
    mobile_number = request.form.get('mobile_number', '').strip() or g.user.get('phone', '')
    email = request.form.get('email', '').strip() or g.user.get('email', '')
    farm_name = request.form.get('farm_name', '').strip()
    farm_address = request.form.get('farm_address', '').strip() or g.user.get('location', '')
    farm_location = request.form.get('farm_location', '').strip() or farm_address
    district = request.form.get('district', '').strip() or g.user.get('district', 'Coimbatore')
    document_type = request.form.get('document_type', '').strip()
    document_number = request.form.get('document_number', '').strip()

    if not document_type:
        flash("Please select a document type for verification.", "warning")
        return redirect(url_for('farmer_dashboard') + '#verification')

    sample_cert_key = request.form.get('sample_certificate', '').strip()
    saved_doc_path = None
    if 'document_file' in request.files and request.files['document_file'].filename:
        doc_file = request.files['document_file']
        saved_doc_path = save_verification_file(doc_file)
        if not saved_doc_path:
            flash("Invalid file format. Allowed formats: PDF, PNG, JPG, JPEG.", "danger")
            return redirect(url_for('farmer_dashboard') + '#verification')
    elif sample_cert_key in SAMPLE_FARMER_CERTIFICATES:
        saved_doc_path = SAMPLE_FARMER_CERTIFICATES[sample_cert_key]['file']
        if not document_type:
            document_type = SAMPLE_FARMER_CERTIFICATES[sample_cert_key]['doc_type']
        if not document_number:
            document_number = SAMPLE_FARMER_CERTIFICATES[sample_cert_key]['sample_number']
    else:
        flash("Please upload a valid identity/business document or select a Sample Certification.", "warning")
        return redirect(url_for('farmer_dashboard') + '#verification')

    add_doc_path = None
    if 'additional_document_file' in request.files and request.files['additional_document_file'].filename:
        add_doc_path = save_verification_file(request.files['additional_document_file'])

    ok, msg, v_id = submit_seller_verification(
        farmer_id=g.user['id'],
        seller_name=seller_name,
        mobile_number=mobile_number,
        farm_name=farm_name,
        farm_address=farm_address,
        farm_location=farm_location,
        district=district,
        document_type=document_type,
        document_number=document_number,
        document_file=saved_doc_path,
        additional_document_file=add_doc_path,
        email=email
    )

    if ok:
        flash("✓ Verification documents submitted successfully! Admin review in progress.", "success")
        log_activity("Seller Verification Submitted", f"Farmer {seller_name} (#{g.user['id']}) submitted verification documents.")
    else:
        flash(f"Failed to submit verification: {msg}", "danger")

    return redirect(url_for('farmer_dashboard') + '#verification')

@app.route('/admin/seller-verifications/<int:verification_id>/review', methods=['POST'])
@login_required
@admin_required
def admin_review_verification_route(verification_id):
    """Admin approves or rejects seller verification."""
    data = request.get_json(silent=True) or request.form
    action = (data.get('action') or '').strip().lower()
    rejection_reason = (data.get('rejection_reason') or '').strip()
    notes = (data.get('admin_notes') or '').strip()

    if action not in ('approve', 'reject'):
        if request.is_json:
            return jsonify({'success': False, 'message': 'Action must be approve or reject'}), 400
        flash("Action must be approve or reject.", "warning")
        return redirect(url_for('admin_dashboard') + '#verifications')

    if action == 'reject' and not rejection_reason:
        if request.is_json:
            return jsonify({'success': False, 'message': 'Rejection reason is required.'}), 400
        flash("Rejection reason is required when rejecting verification.", "danger")
        return redirect(url_for('admin_dashboard') + '#verifications')

    ok, msg = admin_review_seller_verification(
        verification_id=verification_id,
        admin_id=g.user['id'],
        action=action,
        rejection_reason=rejection_reason,
        notes=notes
    )

    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    if ok:
        flash(f"✓ {msg}", "success")
        log_activity("Seller Verification Decision", f"Admin {action}ed verification #{verification_id}")
    else:
        flash(f"⚠️ {msg}", "danger")

    return redirect(url_for('admin_dashboard') + '#verifications')

# ==========================================
# Buyer Reviews and Rating System Routes
# ==========================================

def _safe_cast(data, key, cast=int, default=None):
    val = data.get(key)
    if val in (None, ''):
        return default
    try:
        return cast(val)
    except (ValueError, TypeError):
        return default


@app.route('/api/reviews/submit', methods=['POST'])
@app.route('/buyer/reviews/submit', methods=['POST'])
@login_required
@buyer_required
def submit_review_route():
    """Buyer submits rating and review for a delivered order, completed direct meeting, or sale, or updates an existing review."""
    data = request.get_json(silent=True) or request.form
    review_id = _safe_cast(data, 'review_id', int)

    order_id = _safe_cast(data, 'order_id', int)
    farmer_id = _safe_cast(data, 'farmer_id', int)
    meeting_id = _safe_cast(data, 'meeting_id', int)
    transaction_id = _safe_cast(data, 'transaction_id', int)
    product_id = _safe_cast(data, 'product_id', int)
    review_title = (data.get('review_title') or '').strip()
    rating = _safe_cast(data, 'rating', float, 5.0)
    comment = (data.get('comment') or '').strip()
    quality_rating = _safe_cast(data, 'quality_rating', float, rating)
    freshness_rating = _safe_cast(data, 'freshness_rating', float, rating)
    delivery_rating = _safe_cast(data, 'delivery_rating', float) or freshness_rating or rating
    communication_rating = _safe_cast(data, 'communication_rating', float, rating)
    price_rating = _safe_cast(data, 'price_rating', float, rating)
    overall_rating = _safe_cast(data, 'overall_rating', float, rating)

    # Optional uploaded produce photo
    review_photo = None
    if 'review_photo' in request.files and request.files['review_photo'].filename:
        review_photo = validate_and_save_image(request.files['review_photo'])

    next_url = (request.form.get('next_url') or request.referrer or (url_for('buyer_dashboard') + '#reviews'))
    if '#customerReviewsSection' not in next_url and ('/rescue-product/' in next_url or '/listing/' in next_url):
        next_url += '#customerReviewsSection'

    # If review_id is provided, perform review edit/update
    if review_id:
        ok, msg, r_id = update_buyer_review(
            review_id=review_id,
            buyer_id=g.user['id'],
            rating=rating,
            comment=comment,
            quality_rating=quality_rating,
            freshness_rating=freshness_rating,
            communication_rating=communication_rating,
            price_rating=price_rating,
            overall_rating=overall_rating,
            review_photo=review_photo,
            review_title=review_title,
            delivery_rating=delivery_rating
        )
        if request.is_json:
            return jsonify({'success': ok, 'message': msg, 'review_id': r_id}), (200 if ok else 400)
        if ok:
            flash(f"⭐ {msg}", "success")
        else:
            flash(f"⚠️ {msg}", "danger")
        return redirect(next_url)

    if not farmer_id and not order_id:
        if meeting_id:
            m = get_meeting_by_id(meeting_id)
            if m:
                farmer_id = m['farmer_id']
        elif transaction_id:
            s = get_direct_sale_by_id(transaction_id)
            if s:
                farmer_id = s['farmer_id']

    if not farmer_id and not order_id:
        msg = "Farmer ID or valid order/meeting/transaction reference is required."
        if request.is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(msg, "warning")
        return redirect(next_url)

    ok, msg, r_id = submit_buyer_review(
        buyer_id=g.user['id'],
        farmer_id=farmer_id,
        rating=rating,
        comment=comment,
        quality_rating=quality_rating,
        freshness_rating=freshness_rating,
        communication_rating=communication_rating,
        price_rating=price_rating,
        overall_rating=overall_rating,
        meeting_id=meeting_id,
        transaction_id=transaction_id,
        product_id=product_id,
        review_photo=review_photo,
        order_id=order_id,
        review_title=review_title,
        delivery_rating=delivery_rating
    )

    if request.is_json:
        return jsonify({'success': ok, 'message': msg, 'review_id': r_id}), (200 if ok else 400)

    if ok:
        flash(f"⭐ {msg}", "success")
    else:
        flash(f"⚠️ {msg}", "danger")
    return redirect(next_url)

@app.route('/api/reviews/<int:review_id>/edit', methods=['POST'])
@app.route('/buyer/reviews/<int:review_id>/edit', methods=['POST'])
@login_required
@buyer_required
def edit_review_route(review_id):
    """Buyer updates/edits an existing submitted review."""
    data = request.get_json(silent=True) or request.form
    rating = _safe_cast(data, 'rating', float, 5.0)
    review_title = (data.get('review_title') or '').strip()
    comment = (data.get('comment') or '').strip()
    quality_rating = _safe_cast(data, 'quality_rating', float, rating)
    freshness_rating = _safe_cast(data, 'freshness_rating', float, rating)
    delivery_rating = _safe_cast(data, 'delivery_rating', float) or freshness_rating or rating
    communication_rating = _safe_cast(data, 'communication_rating', float, rating)
    price_rating = _safe_cast(data, 'price_rating', float, rating)
    overall_rating = _safe_cast(data, 'overall_rating', float, rating)

    review_photo = None
    if 'review_photo' in request.files and request.files['review_photo'].filename:
        review_photo = validate_and_save_image(request.files['review_photo'])

    next_url = (request.form.get('next_url') or request.referrer or (url_for('buyer_dashboard') + '#reviews'))
    if '#customerReviewsSection' not in next_url and ('/rescue-product/' in next_url or '/listing/' in next_url):
        next_url += '#customerReviewsSection'

    ok, msg, r_id = update_buyer_review(
        review_id=review_id,
        buyer_id=g.user['id'],
        rating=rating,
        comment=comment,
        quality_rating=quality_rating,
        freshness_rating=freshness_rating,
        communication_rating=communication_rating,
        price_rating=price_rating,
        overall_rating=overall_rating,
        review_photo=review_photo,
        review_title=review_title,
        delivery_rating=delivery_rating
    )

    if request.is_json:
        return jsonify({'success': ok, 'message': msg, 'review_id': r_id}), (200 if ok else 400)

    if ok:
        flash(f"⭐ {msg}", "success")
    else:
        flash(f"⚠️ {msg}", "danger")
    return redirect(next_url)

@app.route('/seller/reviews/<int:review_id>/respond', methods=['POST'])
@app.route('/api/seller/reviews/<int:review_id>/respond', methods=['POST'])
@login_required
@farmer_required
def route_respond_seller_review(review_id):
    """Seller posts an official response to a buyer's review."""
    data = request.get_json(silent=True) or request.form
    response_text = (data.get('response_text') or data.get('seller_response') or data.get('reply') or '').strip()

    if not response_text:
        msg = "Response text cannot be empty."
        if request.is_json:
            return jsonify({'success': False, 'message': msg}), 400
        flash(msg, "warning")
        return redirect(url_for('farmer_dashboard') + '#reviews')

    ok, msg = respond_seller_review(review_id, g.user['id'], response_text)
    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    if ok:
        flash(f"✓ {msg}", "success")
    else:
        flash(f"⚠️ {msg}", "danger")

    redirect_to = request.form.get('redirect_to') or (url_for('farmer_dashboard') + '#reviews')
    return redirect(redirect_to)

@app.route('/meetings/<int:meeting_id>/confirm', methods=['POST'])
@app.route('/api/meetings/<int:meeting_id>/confirm', methods=['POST'])
@login_required
def route_confirm_meeting(meeting_id):
    """Buyer or Farmer confirms an appointment."""
    notes = request.form.get('notes') or 'Confirmed by participant'
    ok, msg = respond_direct_meeting(
        meeting_id=meeting_id,
        user_id=g.user['id'],
        action='accept',
        notes=notes
    )
    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    if ok:
        flash(f"✅ {msg}", "success")
    else:
        flash(f"⚠️ {msg}", "danger")

    redirect_to = request.form.get('redirect_to') or request.referrer or url_for('view_direct_meeting', meeting_id=meeting_id)
    return redirect(redirect_to)

@app.route('/meetings/<int:meeting_id>/cancel', methods=['POST'])
@app.route('/api/meetings/<int:meeting_id>/cancel', methods=['POST'])
@login_required
def route_cancel_meeting(meeting_id):
    """Buyer or Farmer cancels an appointment with an optional reason."""
    reason = (request.form.get('cancellation_reason') or request.form.get('reason') or 'Cancelled by user').strip()
    ok, msg = respond_direct_meeting(
        meeting_id=meeting_id,
        user_id=g.user['id'],
        action='cancel',
        notes=reason
    )
    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    if ok:
        flash(f"ℹ️ {msg}", "info")
    else:
        flash(f"⚠️ {msg}", "danger")

    redirect_to = request.form.get('redirect_to') or request.referrer or url_for('view_direct_meeting', meeting_id=meeting_id)
    return redirect(redirect_to)

    if request.is_json:
        return jsonify({'success': ok, 'message': msg, 'review_id': r_id}), (200 if ok else 400)

    if ok:
        flash(f"⭐ {msg}", "success")
    else:
        flash(f"⚠️ {msg}", "danger")
    return redirect(next_url)

@app.route('/api/seller/product-reviews', methods=['GET'])
@login_required
@farmer_required
def api_seller_product_reviews():
    """API endpoint returning product reviews and product-wise breakdown for the logged-in seller."""
    data = get_seller_product_reviews_dashboard(g.user['id'])
    return jsonify({
        'success': True,
        'summary': data['summary'],
        'product_groups': data['product_groups'],
        'reviews': data['reviews']
    })

@app.route('/seller/<int:seller_id>')
@app.route('/farmer/<int:seller_id>')
def view_seller_profile(seller_id):
    """Public profile for a farmer/seller showing verification badge, ratings breakdown, reviews, and active listings."""
    seller = auth_service.get_user_by_id(seller_id)
    if not seller:
        flash("Seller profile not found.", "warning")
        return redirect(url_for('browse_rescue_products'))

    verification = get_seller_verification_by_farmer_id(seller_id)
    is_verified = bool(seller.get('is_verified_seller') or seller.get('verification_status') == 'Verified' or (verification and verification.get('status') == 'Verified'))

    reviews = get_farmer_reviews(seller_id)
    rating_summary = get_farmer_rating_summary(seller_id)
    rescue_products = get_farmer_rescue_products(seller_id)

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT * FROM listings
        WHERE farmer_id = ? AND status = 'Available'
        ORDER BY created_at DESC
    """, (seller_id,))
    regular_listings = cursor.fetchall()
    conn.close()

    return render_template(
        'seller_profile.html',
        seller=seller,
        verification=verification,
        is_verified=is_verified,
        reviews=reviews,
        rating_summary=rating_summary,
        rescue_products=rescue_products,
        regular_listings=regular_listings
    )

@app.route('/buyer/reviews')
@login_required
@buyer_required
def buyer_reviews_view():
    """Buyer views submitted reviews and completed transactions waiting for review."""
    reviewable = get_completed_transactions_for_review(g.user['id'])
    my_reviews = get_buyer_reviews_submitted(g.user['id'])
    return render_template('buyer_reviews.html', reviewable_items=reviewable, my_reviews=my_reviews)

@app.route('/farmer/reviews')
@login_required
@farmer_required
def farmer_reviews_view():
    """Farmer views all received buyer reviews and detailed rating metrics."""
    reviews = get_farmer_reviews(g.user['id'])
    summary = get_farmer_rating_summary(g.user['id'])
    return render_template('farmer_reviews.html', reviews=reviews, rating_summary=summary)

@app.route('/admin/reviews/<int:review_id>/delete', methods=['POST'])
@login_required
@admin_required
def admin_delete_review_route(review_id):
    """Admin moderates/removes an inappropriate review."""
    res = delete_buyer_review(review_id)
    ok, msg = res[0], res[1]
    if request.is_json:
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)
    if ok:
        flash(f"✓ {msg}", "info")
    else:
        flash(f"⚠️ {msg}", "danger")
    return redirect(url_for('admin_dashboard') + '#reviews')

# ============================================================================
# REACT NATIVE MOBILE APP REST API ENDPOINTS (/api/mobile/*)
# ============================================================================

def _mobile_base_url():
    base = request.host_url.rstrip('/')
    if 'onrender.com' in base and base.startswith('http://'):
        base = base.replace('http://', 'https://', 1)
    return base

def _serialize_mobile_listing(row):
    item = dict(row)
    photo_file = item.get('photo') or resolve_crop_photo(item.get('crop_name', ''), item.get('category', ''))
    base = _mobile_base_url()
    if photo_file.startswith(('http://', 'https://')):
        item['photo_url'] = photo_file
    elif photo_file.startswith('/'):
        item['photo_url'] = base + photo_file
    else:
        item['photo_url'] = f"{base}/static/uploads/{photo_file}"
    item['photo'] = photo_file
    price = float(item.get('price_per_unit') or 0)
    orig = float(item.get('original_price') or 0)
    item['discount_percent'] = int(round(((orig - price) / orig) * 100)) if orig > price and orig > 0 else 0
    urg = get_listing_urgency_info(item)
    item['is_urgent'] = urg['is_urgent']
    item['urgency_badge'] = urg['level']
    _, age_label = calculate_listing_age(item.get('created_at'))
    item['age_label'] = age_label
    return item

@app.route('/api/mobile/home', methods=['GET'])
def api_mobile_home():
    """Mobile home dashboard summary: KPIs, urgent rescue highlights, and fresh harvests."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available'")
    available_count = cursor.fetchone()[0]
    cursor.execute("""
        SELECT COUNT(*) FROM listings
        WHERE status = 'Available'
          AND ((julianday('now') - julianday(created_at)) >= 3 OR urgency_level = 'Urgent Sale')
    """)
    urgent_count = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Sold'")
    rescued_count = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM users WHERE is_active = 1")
    total_users = cursor.fetchone()[0]

    cursor.execute("""
        SELECT l.*, COALESCE(u.is_verified_seller, 0) AS is_verified_seller,
               COALESCE(u.seller_rating, 4.8) AS seller_rating,
               COALESCE(u.total_reviews, 0) AS total_reviews
        FROM listings l
        LEFT JOIN users u ON l.farmer_id = u.id
        WHERE l.status = 'Available'
          AND ((julianday('now') - julianday(l.created_at)) >= 3 OR l.urgency_level = 'Urgent Sale')
        ORDER BY (CASE WHEN l.urgency_level = 'Urgent Sale' THEN 0 ELSE 1 END), l.id ASC
        LIMIT 10
    """)
    urgent_items = [_serialize_mobile_listing(r) for r in cursor.fetchall()]

    cursor.execute("""
        SELECT l.*, COALESCE(u.is_verified_seller, 0) AS is_verified_seller,
               COALESCE(u.seller_rating, 4.8) AS seller_rating,
               COALESCE(u.total_reviews, 0) AS total_reviews
        FROM listings l
        LEFT JOIN users u ON l.farmer_id = u.id
        WHERE l.status = 'Available'
        ORDER BY l.created_at DESC
        LIMIT 8
    """)
    fresh_items = [_serialize_mobile_listing(r) for r in cursor.fetchall()]
    conn.close()

    try:
        announcements = [dict(a) for a in get_active_broadcast_announcements()]
    except Exception:
        announcements = []

    return jsonify({
        'success': True,
        'stats': {
            'available_count': available_count,
            'urgent_count': urgent_count,
            'rescued_count': rescued_count,
            'total_users': total_users
        },
        'urgent_listings': urgent_items,
        'fresh_listings': fresh_items,
        'announcements': announcements,
        'districts': TN_DISTRICTS,
        'categories': CROP_CATEGORIES
    }), 200

@app.route('/api/mobile/listings', methods=['GET'])
def api_mobile_listings():
    """Search & filter produce listings (supports Urgent Rescue, district, category, quantity & price ranges)."""
    q = request.args.get('q', '').strip()
    category = request.args.get('category', '').strip()
    district = request.args.get('district', '').strip()
    urgency = request.args.get('urgency', '').strip()
    min_qty = request.args.get('min_qty', '').strip()
    max_qty = request.args.get('max_qty', '').strip()
    min_price = request.args.get('min_price', '').strip()
    max_price = request.args.get('max_price', '').strip()
    sort_by = request.args.get('sort', 'urgent').strip()

    min_q_val, max_q_val = _parse_range_pair(min_qty, max_qty)
    min_p_val, max_p_val = _parse_range_pair(min_price, max_price)

    conn = get_db()
    cursor = conn.cursor()
    query = """
        SELECT l.*, COALESCE(u.is_verified_seller, 0) AS is_verified_seller,
               COALESCE(u.seller_rating, 4.8) AS seller_rating,
               COALESCE(u.total_reviews, 0) AS total_reviews
        FROM listings l
        LEFT JOIN users u ON l.farmer_id = u.id
        WHERE l.status = 'Available'
    """
    params = []
    if q:
        like = f"%{q}%"
        query += " AND (l.crop_name LIKE ? OR l.district LIKE ? OR l.village_town LIKE ? OR l.farmer_name LIKE ? OR l.category LIKE ?)"
        params.extend([like, like, like, like, like])
    if category and category != 'All':
        cat_l = category.lower()
        if cat_l in ('vegetables', 'fresh vegetables'):
            query += " AND LOWER(l.category) IN ('vegetables', 'leafy vegetables', 'fresh vegetables')"
        elif cat_l in ('fruits', 'fresh fruits'):
            query += " AND LOWER(l.category) IN ('fruits', 'fresh fruits')"
        elif cat_l in ('other', 'other products', 'other farm products'):
            query += " AND LOWER(l.category) NOT IN ('vegetables', 'leafy vegetables', 'fresh vegetables', 'fruits', 'fresh fruits', 'flowers')"
        else:
            query += " AND LOWER(l.category) = ?"
            params.append(cat_l)
    if district and district != 'All':
        if district.lower() in ('trichy', 'tiruchirappalli'):
            query += " AND (LOWER(l.district) LIKE '%trichy%' OR LOWER(l.district) LIKE '%tiruchirappalli%')"
        else:
            query += " AND LOWER(l.district) LIKE ?"
            params.append(f"%{district.lower()}%")
    if min_q_val is not None:
        query += " AND l.quantity >= ?"
        params.append(min_q_val)
    if max_q_val is not None:
        query += " AND l.quantity <= ?"
        params.append(max_q_val)
    if min_p_val is not None:
        query += " AND l.price_per_unit >= ?"
        params.append(min_p_val)
    if max_p_val is not None:
        query += " AND l.price_per_unit <= ?"
        params.append(max_p_val)
    if urgency == 'urgent_only':
        query += " AND ((julianday('now') - julianday(l.created_at)) >= 3 OR l.urgency_level = 'Urgent Sale')"

    if sort_by == 'price_low':
        query += " ORDER BY l.price_per_unit ASC"
    elif sort_by == 'price_high':
        query += " ORDER BY l.price_per_unit DESC"
    elif sort_by == 'newest':
        query += " ORDER BY l.created_at DESC"
    else:
        query += " ORDER BY (CASE WHEN l.urgency_level = 'Urgent Sale' THEN 0 ELSE 1 END), l.id ASC"

    cursor.execute(query + " LIMIT 60", params)
    items = [_serialize_mobile_listing(r) for r in cursor.fetchall()]
    conn.close()
    return jsonify({'success': True, 'count': len(items), 'listings': items}), 200

@app.route('/api/mobile/rescue-products', methods=['GET'])
def api_mobile_rescue_products():
    """Return Rescue Market products with full photo URLs for React Native."""
    q = request.args.get('q', '').strip()
    category = request.args.get('category', 'All').strip()
    district = request.args.get('district', 'All').strip()
    sort_by = request.args.get('sort', 'recent').strip()

    filters = {'category': category, 'district': district, 'search_q': q}
    products = get_shared_rescue_products(filters, sort_by=sort_by)
    base = _mobile_base_url()
    serialized = []
    for p in products:
        item = dict(p)
        photo_file = item.get('photo') or resolve_crop_photo(item.get('product_name', ''), item.get('category', ''))
        item['photo_url'] = photo_file if photo_file.startswith(('http://', 'https://')) else f"{base}/static/uploads/{photo_file}"
        serialized.append(item)
    return jsonify({'success': True, 'count': len(serialized), 'products': serialized}), 200


@app.route('/api/mobile/rescue-product/<int:product_id>', methods=['GET'])
def api_mobile_rescue_product_detail(product_id):
    """Detailed Rescue Market product payload with extra photos and verified seller info."""
    product = get_rescue_product_by_id(product_id)
    if not product:
        return jsonify({'success': False, 'error': 'Rescue product not found'}), 404
    base = _mobile_base_url()
    item = dict(product)
    pf = item.get('photo') or resolve_crop_photo(item.get('product_name', ''), item.get('category', ''))
    item['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"
    extras = item.get('additional_photos') or []
    if isinstance(extras, str):
        try:
            extras = json.loads(extras)
        except Exception:
            extras = []
    item['additional_photo_urls'] = [
        p if str(p).startswith(('http://', 'https://')) else f"{base}/static/uploads/{p}"
        for p in extras if p
    ]
    seller = auth_service.get_user_by_id(item['farmer_id']) if item.get('farmer_id') else None
    rating_summary = get_farmer_rating_summary(item['farmer_id']) if item.get('farmer_id') else {}
    return jsonify({
        'success': True,
        'product': item,
        'seller': {
            'id': seller['id'],
            'name': seller['name'],
            'phone': seller.get('phone'),
            'district': seller.get('district'),
            'location': seller.get('location'),
            'is_verified_seller': bool(seller.get('is_verified_seller') or seller.get('verification_status') == 'Verified')
        } if seller else None,
        'rating_summary': rating_summary or {}
    }), 200

@app.route('/api/mobile/listing/<int:listing_id>', methods=['GET'])
def api_mobile_listing_detail(listing_id):
    """Detailed product payload with seller info, stock, and buyer reviews."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT l.*, COALESCE(u.is_verified_seller, 0) AS is_verified_seller,
               COALESCE(u.seller_rating, 4.8) AS seller_rating,
               COALESCE(u.total_reviews, 0) AS total_reviews,
               u.location AS seller_location
        FROM listings l
        LEFT JOIN users u ON l.farmer_id = u.id
        WHERE l.id = ?
    """, (listing_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return jsonify({'success': False, 'error': 'Listing not found'}), 404

    item = _serialize_mobile_listing(row)
    item['available_stock'] = get_available_stock(listing_id)
    reviews = get_product_reviews(crop_name=item['crop_name'], farmer_id=item['farmer_id'])
    rating_summary = get_product_rating_summary(crop_name=item['crop_name'], farmer_id=item['farmer_id'])
    favorited = bool(g.user and g.user['role'] in ('buyer', 'admin') and is_farmer_favorited(g.user['id'], item['farmer_id']))
    return jsonify({
        'success': True,
        'listing': item,
        'is_favorited': favorited,
        'reviews': [dict(r) for r in reviews] if reviews else [],
        'rating_summary': rating_summary
    }), 200

@app.route('/api/mobile/orders/create', methods=['POST'])
def api_mobile_create_order():
    """Create a pending direct checkout order from mobile for UPI QR, Razorpay, or COD."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401

    data = request.get_json(silent=True) or {}
    listing_id = data.get('listing_id')
    rescue_product_id = data.get('rescue_product_id')

    if not listing_id and rescue_product_id:
        listing_id = ensure_listing_for_rescue_product(int(rescue_product_id))
    if not listing_id:
        return jsonify({'success': False, 'error': 'listing_id or rescue_product_id is required'}), 400

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (int(listing_id),))
    listing = cursor.fetchone()
    if not listing:
        conn.close()
        return jsonify({'success': False, 'error': 'Produce listing not found'}), 404

    avail = get_available_stock(listing['id'])
    if avail <= 0:
        conn.close()
        return jsonify({'success': False, 'error': 'This produce is currently sold out'}), 400

    try:
        qty = float(data.get('quantity') or min(10.0, avail))
    except (ValueError, TypeError):
        qty = min(10.0, avail)
    qty = max(1.0, min(qty, avail))

    delivery_mode = (data.get('delivery_mode') or 'pickup').strip().lower()
    delivery_pref = 'Agri-Logistics Delivery' if delivery_mode == 'delivery' else 'Direct Farmgate Pickup'
    delivery_charges = 60.0 if delivery_mode == 'delivery' else 0.0
    delivery_addr = (data.get('delivery_address') or g.user.get('location') or 'Farmgate Pickup').strip()
    subtotal = round(qty * float(listing['price_per_unit']), 2)
    total_amount = round(subtotal + delivery_charges, 2)

    import random as _rnd
    order_code = f"ORD-2026-{uuid.uuid4().hex[:6].upper()}"
    handover_otp = f"{_rnd.randint(100000, 999999)}"
    handover_qr_token = str(uuid.uuid4())
    cursor.execute("""
        INSERT INTO enquiries (
            listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
            offered_price, requested_quantity, delivery_preference,
            total_price, delivery_charges, delivery_address, message,
            status, payment_status, payment_method,
            order_code, handover_otp, handover_qr_token
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 'Unpaid', 'Online', ?, ?, ?)
    """, (
        listing['id'], g.user['id'], g.user['name'], g.user.get('phone') or '9876543210',
        g.user['email'], listing['price_per_unit'], qty, delivery_pref,
        subtotal, delivery_charges, delivery_addr,
        f"Mobile app direct order for {qty} {listing['unit']} of {listing['crop_name']}.",
        order_code, handover_otp, handover_qr_token
    ))
    order_id = cursor.lastrowid
    conn.commit()
    conn.close()

    base = _mobile_base_url()
    return jsonify({
        'success': True,
        'order_id': order_id,
        'listing_id': listing['id'],
        'crop_name': listing['crop_name'],
        'quantity': qty,
        'unit': listing['unit'],
        'subtotal': subtotal,
        'delivery_charges': delivery_charges,
        'total_amount': total_amount,
        'qr_image_url': f"{base}/static/images/farmfresh_razorpay_qr.png"
    }), 201

@app.route('/api/mobile/buyer/dashboard', methods=['GET'])
def api_mobile_buyer_dashboard():
    """Return full Buyer Dashboard data (orders, meetings, reschedules, reviews, notifications)."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.crop_name, l.unit, l.photo, l.district, l.village_town,
               l.farmer_name, l.farmer_phone, l.farmer_id
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE e.buyer_id = ?
        ORDER BY e.created_at DESC LIMIT 40
    """, (g.user['id'],))
    orders = []
    base = _mobile_base_url()
    for r in cursor.fetchall():
        o = dict(r)
        pf = o.get('photo') or resolve_crop_photo(o.get('crop_name', ''), '')
        o['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"
        orders.append(o)
    conn.close()

    meetings = get_buyer_meetings(g.user['id'])
    reschedules = get_reschedule_requests_for_user(g.user['id'], 'buyer')
    reviews = get_buyer_reviews_submitted(g.user['id'])
    notifications = get_user_notifications(g.user['id'], limit=30)
    offers = get_buyer_received_offers(g.user['id'])
    payments = get_buyer_payments(g.user['id'])
    favorites = get_buyer_favorites(g.user['id'])
    direct_sales = get_direct_sales_for_user(g.user['id'], 'buyer')
    unread_count = get_unread_notifications_count(g.user['id'])

    return jsonify({
        'success': True,
        'user': {
            'id': g.user['id'],
            'name': g.user['name'],
            'email': g.user['email'],
            'phone': g.user.get('phone'),
            'role': g.user['role'],
            'district': g.user.get('district'),
            'location': g.user.get('location')
        },
        'stats': {
            'total_orders': len(orders),
            'delivered_orders': sum(1 for o in orders if o.get('status') in ('Delivered', 'Completed')),
            'meetings_count': len(meetings),
            'reviews_count': len(reviews),
            'offers_count': len(offers),
            'unread_notifications': unread_count
        },
        'orders': orders,
        'meetings': [dict(m) for m in meetings],
        'reschedules': [dict(r) for r in reschedules],
        'reviews': [dict(r) for r in reviews],
        'notifications': [dict(n) for n in notifications],
        'offers': [dict(o) for o in offers],
        'payments': [dict(p) for p in payments],
        'favorites': [dict(f) for f in favorites],
        'direct_sales': direct_sales
    }), 200

@app.route('/api/mobile/farmer/dashboard', methods=['GET'])
def api_mobile_farmer_dashboard():
    """Return full Seller/Farmer Dashboard data (listings, orders, meetings, verification, reviews)."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE farmer_id = ? ORDER BY created_at DESC LIMIT 40", (g.user['id'],))
    listings = [_serialize_mobile_listing(r) for r in cursor.fetchall()]

    cursor.execute("""
        SELECT e.*, l.crop_name, l.unit, l.photo
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        WHERE l.farmer_id = ?
        ORDER BY e.created_at DESC LIMIT 40
    """, (g.user['id'],))
    orders = [dict(r) for r in cursor.fetchall()]
    conn.close()

    meetings = get_farmer_meetings(g.user['id'])
    reschedules = get_reschedule_requests_for_user(g.user['id'], 'farmer')
    verification = get_seller_verification_by_farmer_id(g.user['id'])
    reviews = get_farmer_reviews(g.user['id'])
    rating_summary = get_farmer_rating_summary(g.user['id'])
    notifications = get_user_notifications(g.user['id'], limit=30)
    offers = get_farmer_offers(g.user['id'])
    rescue_products_raw = get_farmer_rescue_products(g.user['id'])
    rescue_products = []
    base = _mobile_base_url()
    for rp in rescue_products_raw:
        rpd = dict(rp)
        pf = rpd.get('photo') or resolve_crop_photo(rpd.get('product_name', ''), rpd.get('category', ''))
        rpd['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"
        rescue_products.append(rpd)
    direct_sales = get_direct_sales_for_user(g.user['id'], 'farmer')
    payments = get_farmer_payments(g.user['id'])
    unread_count = get_unread_notifications_count(g.user['id'])

    total_rev = sum(float(o.get('total_price') or 0) for o in orders if o.get('payment_status') == 'Paid' or o.get('status') in ('Delivered', 'Completed'))

    return jsonify({
        'success': True,
        'user': {
            'id': g.user['id'],
            'name': g.user['name'],
            'email': g.user['email'],
            'phone': g.user.get('phone'),
            'role': g.user['role'],
            'district': g.user.get('district'),
            'is_verified_seller': g.user.get('is_verified_seller', 0),
            'verification_status': g.user.get('verification_status', 'Not Verified')
        },
        'stats': {
            'total_listings': len(listings),
            'active_listings': sum(1 for l in listings if l.get('status') == 'Available'),
            'total_orders': len(orders),
            'total_revenue': round(total_rev, 2),
            'avg_rating': rating_summary.get('average_rating', 0) if rating_summary else 0,
            'total_reviews': rating_summary.get('total_reviews', 0) if rating_summary else 0,
            'unread_notifications': unread_count
        },
        'listings': listings,
        'orders': orders,
        'meetings': [dict(m) for m in meetings],
        'reschedules': [dict(r) for r in reschedules],
        'verification': dict(verification) if verification else None,
        'reviews': [dict(r) for r in reviews],
        'notifications': [dict(n) for n in notifications],
        'offers': [dict(o) for o in offers],
        'rescue_products': rescue_products,
        'direct_sales': direct_sales,
        'payments': [dict(p) for p in payments]
    }), 200

@app.route('/api/mobile/farmer/listings', methods=['POST'])
def api_mobile_farmer_add_listing():
    """Allow Farmer/Seller to publish a new produce listing directly from React Native."""
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403

    data = request.get_json(silent=True) or {}
    crop_name = (data.get('crop_name') or '').strip()
    category = (data.get('category') or 'Vegetables').strip()
    district = (data.get('district') or g.user.get('district') or 'Coimbatore').strip()
    village_town = (data.get('village_town') or g.user.get('location') or district).strip()
    pin_code = (data.get('pin_code') or g.user.get('pin_code') or '641001').strip()
    unit = (data.get('unit') or 'kg').strip()
    urgency_level = (data.get('urgency_level') or 'Normal').strip()
    description = (data.get('description') or f"Fresh farm harvest: {crop_name}").strip()

    try:
        qty_val = float(data.get('quantity') or data.get('quantity_kg') or 0)
        price_val = float(data.get('price_per_unit') or data.get('price_per_kg') or 0)
        orig_price_val = float(data.get('original_price') or round(price_val * 1.3, 2))
    except (ValueError, TypeError):
        return jsonify({'success': False, 'error': 'Valid quantity and price are required'}), 400

    if not crop_name or qty_val <= 0 or price_val <= 0:
        return jsonify({'success': False, 'error': 'Crop name, positive quantity, and positive price are required'}), 400

    harvest_date = (data.get('harvest_date') or date.today().strftime('%Y-%m-%d')).strip()
    estimated_freshness_date = (data.get('estimated_freshness_date') or '').strip() or None
    photo_filename = None
    if data.get('image_base64'):
        photo_filename = save_base64_image(data.get('image_base64'), prefix='produce')
    if not photo_filename:
        photo_filename = resolve_crop_photo(crop_name, category)
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    lat_val, lng_val, _ = get_coordinates_for_location(village_town, district)

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO listings (
            farmer_id, crop_name, category, photo, quantity, unit, price_per_unit,
            original_price, harvest_date, estimated_freshness_date, village_town, district, state, pin_code,
            farmer_name, farmer_phone, whatsapp_number, description, urgency_level,
            status, rescued_from_waste, latitude, longitude, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Tamil Nadu', ?, ?, ?, ?, ?, ?, 'Available', 0, ?, ?, ?, ?)
    """, (
        g.user['id'], crop_name, category, photo_filename, qty_val, unit, price_val,
        orig_price_val, harvest_date, estimated_freshness_date, village_town, district, pin_code,
        g.user['name'], g.user.get('phone') or '9876543210', g.user.get('phone') or '9876543210',
        description, urgency_level, lat_val, lng_val, now_str, now_str
    ))
    new_id = cursor.lastrowid
    conn.commit()
    conn.close()

    create_notification(
        g.user['id'],
        f"🌱 Product Listed for Sale: {crop_name}",
        f"Your {qty_val} {unit} of {crop_name} at ₹{price_val}/{unit} is live from mobile!",
        "success",
        url_for('listing_detail', listing_id=new_id)
    )
    try:
        email_service.send_product_listed_for_sale_email(
            farmer_email=g.user.get('email', ''),
            farmer_name=g.user['name'],
            crop_name=crop_name,
            category=category,
            quantity=qty_val,
            unit=unit,
            price_per_unit=price_val,
            district=district,
            product_url=_mobile_base_url() + url_for('listing_detail', listing_id=new_id),
            is_rescue=(urgency_level == 'Urgent Sale')
        )
    except Exception:
        pass

    return jsonify({'success': True, 'listing_id': new_id, 'photo': photo_filename, 'message': 'Produce listed successfully!'}), 201

@app.route('/manifest.json')
def pwa_manifest():
    """Serve PWA Web App Manifest for Android / Chrome Installable Mobile App."""
    resp = send_from_directory(os.path.join(app.root_path, 'static'), 'manifest.json', mimetype='application/manifest+json')
    resp.headers['Cache-Control'] = 'public, max-age=3600'
    return resp

@app.route('/sw.js')
def pwa_service_worker():
    """Serve PWA Service Worker from root scope."""
    resp = send_from_directory(os.path.join(app.root_path, 'static'), 'sw.js', mimetype='application/javascript')
    resp.headers['Service-Worker-Allowed'] = '/'
    resp.headers['Cache-Control'] = 'no-cache'
    return resp

@app.route('/api/mobile/market-prices', methods=['GET'])
def api_mobile_market_prices():
    """Live Tamil Nadu Mandi market prices for React Native."""
    prices = get_market_prices()
    return jsonify({'success': True, 'prices': [dict(p) for p in prices]}), 200

@app.route('/api/mobile/farmer/listings/<int:listing_id>', methods=['PUT'])
def api_mobile_farmer_update_listing(listing_id):
    """Allow Farmer/Seller (or Admin) to update an existing produce listing from React Native."""
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403

    data = request.get_json(silent=True) or {}
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM listings WHERE id = ?", (listing_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return jsonify({'success': False, 'error': 'Listing not found'}), 404
    if g.user['role'] != 'admin' and row['farmer_id'] != g.user['id']:
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    crop_name = (data.get('crop_name') or row['crop_name']).strip()
    try:
        quantity = float(data.get('quantity') if data.get('quantity') is not None else row['quantity'])
        price_per_unit = float(data.get('price_per_unit') if data.get('price_per_unit') is not None else row['price_per_unit'])
        original_price = float(data.get('original_price') if data.get('original_price') not in (None, '') else (row['original_price'] or round(price_per_unit * 1.3, 2)))
    except (ValueError, TypeError):
        conn.close()
        return jsonify({'success': False, 'error': 'Invalid quantity or price'}), 400

    unit = (data.get('unit') or row['unit'] or 'kg').strip()
    harvest_date = (data.get('harvest_date') or row['harvest_date'] or '').strip()
    estimated_freshness_date = (data.get('estimated_freshness_date') if data.get('estimated_freshness_date') is not None else row['estimated_freshness_date']) or None
    village_town = (data.get('village_town') or row['village_town'] or '').strip()
    pin_code = (data.get('pin_code') or row['pin_code'] or '').strip()
    status = (data.get('status') or row['status']).strip()
    urgency_level = (data.get('urgency_level') or row['urgency_level'] or 'Normal').strip()
    district = (data.get('district') or row['district'] or 'Coimbatore').strip()
    description = (data.get('description') if data.get('description') is not None else row['description']) or ''
    photo_filename = row['photo']
    if data.get('image_base64'):
        saved_photo = save_base64_image(data.get('image_base64'), prefix='produce')
        if saved_photo:
            photo_filename = saved_photo
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

    cursor.execute("""
        UPDATE listings
        SET crop_name = ?, quantity = ?, unit = ?, price_per_unit = ?, original_price = ?,
            harvest_date = ?, estimated_freshness_date = ?, village_town = ?, pin_code = ?,
            status = ?, urgency_level = ?, district = ?, description = ?, photo = ?, updated_at = ?
        WHERE id = ?
    """, (
        crop_name, quantity, unit, price_per_unit, original_price,
        harvest_date, estimated_freshness_date, village_town, pin_code,
        status, urgency_level, district, description, photo_filename, now_str, listing_id
    ))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'message': 'Listing updated successfully'}), 200

@app.route('/api/mobile/farmer/listings/<int:listing_id>', methods=['DELETE'])
def api_mobile_farmer_delete_listing(listing_id):
    """Allow Farmer/Seller (or Admin) to delete their own produce listing from React Native."""
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT farmer_id, crop_name FROM listings WHERE id = ?", (listing_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return jsonify({'success': False, 'error': 'Listing not found'}), 404
    if g.user['role'] != 'admin' and row['farmer_id'] != g.user['id']:
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    cursor.execute("DELETE FROM listings WHERE id = ?", (listing_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'message': f"Deleted listing '{row['crop_name']}'"}), 200

SAMPLE_FARMER_CERTIFICATES = {
    'uzhavar_attai': {
        'key': 'uzhavar_attai',
        'title': 'Uzhavar Attai (TN Farmer ID Certificate)',
        'doc_type': 'Farmer ID / Uzhavar Attai',
        'sample_number': 'TN-AGRI-UZH-2026-88412',
        'file': 'uploads/verifications/sample_uzhavar_attai_cert.png',
    },
    'organic_farm': {
        'key': 'organic_farm',
        'title': 'TNOCD Certified Organic Farm Certificate',
        'doc_type': 'Organic Farm Certificate (TNOCD)',
        'sample_number': 'TNOCD-ORG-2026-44109',
        'file': 'uploads/verifications/sample_organic_farm_cert.png',
    },
    'fssai_agri': {
        'key': 'fssai_agri',
        'title': 'FSSAI Agri-Business Farm Registration',
        'doc_type': 'FSSAI / Farm Business License',
        'sample_number': 'FSSAI-TN-224260009184',
        'file': 'uploads/verifications/sample_fssai_agri_cert.png',
    },
}

@app.route('/api/mobile/sample-certificates', methods=['GET'])
def api_mobile_sample_certificates():
    """Return ready-to-attach Sample Farmer Verification Certificates with live image URLs."""
    base = _mobile_base_url()
    certs = []
    for item in SAMPLE_FARMER_CERTIFICATES.values():
        certs.append({
            **item,
            'image_url': f"{base}/static/{item['file']}"
        })
    return jsonify({'success': True, 'certificates': certs}), 200

@app.route('/api/mobile/farmer/verification/send-otp', methods=['POST'])
def api_mobile_farmer_verification_send_otp():
    """Send a unique 6-digit OTP challenge for multi-factor Seller Verification."""
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403

    data = request.get_json(silent=True) or {}
    email_val = (data.get('email') or g.user.get('email') or '').strip()
    phone_val = (data.get('mobile_number') or g.user.get('phone') or '').strip()

    otp_code, expires_at = create_seller_verification_otp(g.user['id'], email_val, phone_val)

    # Attempt real SMTP delivery if configured
    email_sent = False
    if email_val:
        try:
            html_body = f"""
            <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:1px solid #bbf7d0;border-radius:14px;overflow:hidden;">
              <div style="background:#14532d;color:#fff;padding:18px 22px;">
                <h2 style="margin:0;font-size:18px;">🛡️ FarmFresh Rescue — Unique Seller Verification OTP</h2>
              </div>
              <div style="padding:20px 22px;background:#fff;">
                <p style="font-size:14px;color:#334155;">Hello <strong>{g.user.get('name', 'Farmer')}</strong>,</p>
                <p style="font-size:14px;color:#334155;">Use this unique 6-digit verification code to authenticate your Seller Account on the FarmFresh Rescue mobile app:</p>
                <div style="margin:18px 0;padding:14px;background:#f0fdf4;border:1px dashed #16a34a;border-radius:10px;text-align:center;">
                  <span style="font-size:28px;font-weight:900;letter-spacing:6px;color:#14532d;">{otp_code}</span>
                </div>
                <p style="font-size:12px;color:#64748b;">Valid for 10 minutes (until {expires_at}). Do not share this code with anyone.</p>
              </div>
            </div>
            """
            ok_mail = email_service.send_email(
                to_email=email_val,
                subject=f"🛡️ Your Seller Verification OTP: {otp_code} — FarmFresh Rescue",
                html_content=html_body
            )
            email_sent = bool(ok_mail[0] if isinstance(ok_mail, tuple) else ok_mail)
        except Exception:
            email_sent = False

    masked_email = email_val
    if '@' in email_val:
        u_part, d_part = email_val.split('@', 1)
        masked_email = f"{u_part[:2]}***@{d_part}"

    return jsonify({
        'success': True,
        'email_sent': email_sent,
        'expires_at': expires_at,
        'otp_preview': otp_code,
        'message': (
            f"6-digit Verification OTP sent to {masked_email}."
            if email_sent
            else f"Unique 6-digit Verification OTP generated ({otp_code}) — valid for 10 minutes."
        )
    }), 200


@app.route('/api/mobile/farmer/verification/verify-otp', methods=['POST'])
def api_mobile_farmer_verification_verify_otp():
    """Verify the unique 6-digit OTP challenge for Seller Verification."""
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403

    data = request.get_json(silent=True) or {}
    otp_code = (data.get('otp_code') or '').strip()
    ok, msg = verify_seller_verification_otp(g.user['id'], otp_code)
    if not ok:
        return jsonify({'success': False, 'error': msg}), 400
    return jsonify({'success': True, 'otp_verified': True, 'message': msg}), 200


@app.route('/api/mobile/farmer/verification', methods=['POST'])
def api_mobile_farmer_verification():
    """Submit or re-submit multi-factor unique Seller Verification details from React Native."""
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403

    data = request.get_json(silent=True) or request.form or {}
    seller_name = (data.get('seller_name') or g.user.get('name') or '').strip()
    mobile_number = (data.get('mobile_number') or g.user.get('phone') or '').strip()
    email_val = (data.get('email') or g.user.get('email') or '').strip()
    farm_name = (data.get('farm_name') or '').strip()
    farm_address = (data.get('farm_address') or '').strip()
    district = (data.get('district') or g.user.get('district') or 'Coimbatore').strip()
    sample_cert_key = (data.get('sample_certificate') or '').strip()
    sample_info = SAMPLE_FARMER_CERTIFICATES.get(sample_cert_key)
    document_type = (data.get('document_type') or (sample_info['doc_type'] if sample_info else 'Farmer ID / Uzhavar Attai')).strip()
    document_number = (data.get('document_number') or (sample_info['sample_number'] if sample_info else '')).strip()

    # Multi-factor unique seller authentication fields
    aadhaar_last4 = (data.get('aadhaar_last4') or '').strip()
    pan_or_gst = (data.get('pan_or_gst') or '').strip().upper()
    upi_or_bank_holder = (data.get('upi_or_bank_holder') or '').strip()
    farm_pincode = (data.get('farm_pincode') or '').strip()
    inline_otp = (data.get('otp_code') or '').strip()

    if not seller_name or not mobile_number or not farm_name or not farm_address:
        return jsonify({'success': False, 'error': 'Full name, mobile number, farm/business name, and address are required.'}), 400

    # Check or verify OTP challenge
    otp_ok, otp_at = has_verified_seller_otp(g.user['id'])
    if not otp_ok and inline_otp:
        v_ok, v_msg = verify_seller_verification_otp(g.user['id'], inline_otp)
        if not v_ok:
            return jsonify({'success': False, 'error': v_msg}), 400
        otp_ok, otp_at = has_verified_seller_otp(g.user['id'])

    # Resolve Farm GPS Geo-Tag coordinates
    try:
        farm_lat = float(data.get('farm_lat')) if data.get('farm_lat') not in (None, '') else None
        farm_lng = float(data.get('farm_lng')) if data.get('farm_lng') not in (None, '') else None
    except (ValueError, TypeError):
        farm_lat, farm_lng = None, None
    if farm_lat is None or farm_lng is None:
        farm_lat, farm_lng, _ = get_coordinates_for_location(farm_address, district)

    doc_path = None
    if 'document_file' in request.files:
        doc_path = save_verification_file(request.files['document_file'])
    elif data.get('document_base64'):
        saved_doc = save_base64_image(data.get('document_base64'), folder=VERIFICATIONS_UPLOAD_FOLDER, prefix='verify')
        if saved_doc:
            doc_path = f"uploads/verifications/{saved_doc}"
    elif sample_info:
        doc_path = sample_info['file']
    if not doc_path:
        doc_path = SAMPLE_FARMER_CERTIFICATES['uzhavar_attai']['file']

    selfie_path = None
    if data.get('selfie_base64'):
        saved_selfie = save_base64_image(data.get('selfie_base64'), folder=VERIFICATIONS_UPLOAD_FOLDER, prefix='selfie')
        if saved_selfie:
            selfie_path = f"uploads/verifications/{saved_selfie}"

    res = submit_seller_verification(
        farmer_id=g.user['id'],
        seller_name=seller_name,
        mobile_number=mobile_number,
        farm_name=farm_name,
        farm_address=farm_address,
        farm_location=farm_address,
        district=district,
        document_type=document_type,
        document_number=document_number,
        document_file=doc_path,
        email=email_val,
        aadhaar_last4=aadhaar_last4,
        pan_or_gst=pan_or_gst,
        upi_or_bank_holder=upi_or_bank_holder,
        farm_lat=farm_lat,
        farm_lng=farm_lng,
        farm_pincode=farm_pincode,
        selfie_proof_file=selfie_path,
        otp_verified=otp_ok,
        otp_verified_at=otp_at
    )
    ok, msg = res[0], res[1]
    if not ok:
        return jsonify({'success': False, 'error': msg}), 400

    latest_v = get_seller_verification_by_farmer_id(g.user['id'])
    create_notification(
        g.user['id'],
        "🛡️ Unique Seller Verification Submitted",
        f"Your unique verification ({(latest_v or {}).get('unique_auth_code', 'Pending')}) for {farm_name} is now under Admin review.",
        "info",
        url_for('farmer_dashboard')
    )
    log_activity("Seller Verification Submitted (Mobile)", f"Farmer {seller_name} submitted unique verification for {farm_name}")
    return jsonify({'success': True, 'message': msg, 'verification': latest_v}), 201


def _merge_nearby_products(cursor, c_lat, c_lng, radius_km, search_q='', category_q='', urgent_only=False, sort_by='nearest', my_farmer_id=None):
    """Collect BOTH listings AND rescue_products, compute real Haversine distance & transit time, deduplicate, and filter."""
    base = _mobile_base_url()
    merged = []
    seen_keys = set()

    # 1. Active Produce Listings (regular + urgent)
    cursor.execute("""
        SELECT l.*, COALESCE(u.is_verified_seller, 0) AS is_verified_seller,
               u.seller_auth_id, COALESCE(u.seller_rating, 4.8) AS seller_rating
        FROM listings l
        LEFT JOIN users u ON l.farmer_id = u.id
        WHERE l.status = 'Available' AND l.quantity > 0
        ORDER BY l.created_at DESC
        LIMIT 150
    """)
    for row in cursor.fetchall():
        item = _serialize_mobile_listing(row)
        item['_source'] = 'listing'
        item['is_verified_seller'] = bool(row['is_verified_seller'])
        item['seller_auth_id'] = row['seller_auth_id']
        item['is_mine'] = bool(my_farmer_id and item.get('farmer_id') == my_farmer_id)
        item['is_urgent'] = (item.get('urgency_level') == 'Urgent Sale')
        p_lat, p_lng, resolved_d = get_coordinates_for_location(item.get('village_town') or '', item.get('district') or '')
        dist_info = calculate_haversine_distance(c_lat, c_lng, p_lat, p_lng)
        dkm = float(dist_info.get('distance_km', 0))
        item['distance_km'] = dkm
        item['transit_text'] = dist_info.get('transit_text', 'Same locality')
        item['resolved_district'] = resolved_d
        item['lat'] = p_lat
        item['lng'] = p_lng
        dedup_key = f"{item.get('farmer_id') or 0}::{(item.get('crop_name') or '').strip().lower()}"
        seen_keys.add(dedup_key)
        merged.append(item)

    # 2. Active Rescue Market Products (not already represented in listings)
    cursor.execute("""
        SELECT rp.*, COALESCE(u.is_verified_seller, 0) AS is_verified_seller,
               u.seller_auth_id, COALESCE(u.seller_rating, 4.8) AS seller_rating
        FROM rescue_products rp
        LEFT JOIN users u ON rp.farmer_id = u.id
        WHERE rp.status IN ('Available', 'Partially Reserved') AND rp.quantity > 0
        ORDER BY rp.created_at DESC
        LIMIT 150
    """)
    for row in cursor.fetchall():
        rp = dict(row)
        dedup_key = f"{rp.get('farmer_id') or 0}::{(rp.get('product_name') or '').strip().lower()}"
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)
        photo_file = rp.get('photo') or resolve_crop_photo(rp.get('product_name', ''), rp.get('category', ''))
        photo_url = photo_file if str(photo_file).startswith(('http://', 'https://')) else f"{base}/static/uploads/{photo_file}"
        p_lat, p_lng, resolved_d = get_coordinates_for_location(rp.get('farm_location') or '', rp.get('district') or '')
        dist_info = calculate_haversine_distance(c_lat, c_lng, p_lat, p_lng)
        dkm = float(dist_info.get('distance_km', 0))
        merged.append({
            'id': rp['id'],
            '_source': 'rescue',
            'farmer_id': rp.get('farmer_id'),
            'farmer_name': rp.get('farmer_name') or 'Verified Farmer',
            'crop_name': rp.get('product_name'),
            'product_name': rp.get('product_name'),
            'category': rp.get('category') or 'Vegetables',
            'quantity': rp.get('quantity'),
            'available_quantity': rp.get('quantity'),
            'unit': rp.get('unit') or 'kg',
            'price_per_unit': float(rp.get('rescue_price') or 0),
            'rescue_price': float(rp.get('rescue_price') or 0),
            'original_price': float(rp.get('original_price') or 0),
            'district': rp.get('district') or resolved_d,
            'village_town': rp.get('farm_location') or rp.get('district') or resolved_d,
            'farm_location': rp.get('farm_location') or rp.get('district') or resolved_d,
            'urgency_level': 'Urgent Sale',
            'is_urgent': True,
            'photo': photo_file,
            'photo_url': photo_url,
            'is_verified_seller': bool(rp.get('is_verified_seller')),
            'seller_auth_id': rp.get('seller_auth_id'),
            'seller_rating': float(rp.get('seller_rating') or 4.8),
            'is_mine': bool(my_farmer_id and rp.get('farmer_id') == my_farmer_id),
            'distance_km': dkm,
            'transit_text': dist_info.get('transit_text', 'Same locality'),
            'resolved_district': resolved_d,
            'lat': p_lat,
            'lng': p_lng,
        })

    # Apply radius, category, urgent, and search filters
    out = []
    cat_l = (category_q or '').strip().lower()
    q_l = (search_q or '').strip().lower()
    for item in merged:
        if radius_km > 0 and item['distance_km'] > radius_km:
            continue
        if urgent_only and not item.get('is_urgent'):
            continue
        if cat_l and cat_l != 'all':
            ic = str(item.get('category') or '').strip().lower()
            if cat_l in ('vegetables', 'fresh vegetables'):
                if ic not in ('vegetables', 'leafy vegetables', 'fresh vegetables'):
                    continue
            elif cat_l in ('fruits', 'fresh fruits'):
                if ic not in ('fruits', 'fresh fruits'):
                    continue
            elif cat_l in ('grains', 'grains & pulses'):
                if ic not in ('grains', 'grains & pulses'):
                    continue
            elif cat_l == 'other':
                if ic in ('vegetables', 'leafy vegetables', 'fresh vegetables', 'fruits', 'fresh fruits'):
                    continue
            elif ic != cat_l:
                continue
        if q_l:
            hay = f"{item.get('crop_name','')} {item.get('farmer_name','')} {item.get('district','')} {item.get('village_town','')} {item.get('category','')}".lower()
            if q_l not in hay:
                continue
        out.append(item)

    if sort_by == 'price_low':
        out.sort(key=lambda x: (float(x.get('price_per_unit') or 0), x['distance_km']))
    elif sort_by == 'urgent':
        out.sort(key=lambda x: (0 if x.get('is_urgent') else 1, x['distance_km']))
    elif sort_by == 'mine_first':
        out.sort(key=lambda x: (0 if x.get('is_mine') else 1, x['distance_km']))
    else:
        out.sort(key=lambda x: (x['distance_km'], 0 if x.get('is_urgent') else 1))
    return out


@app.route('/api/mobile/nearby/buyer', methods=['GET'])
def api_mobile_nearby_buyer():
    """Return Nearby Farmers & ALL Produce/Rescue Products sorted by accurate Haversine distance for Buyers."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401

    district_param = (request.args.get('district') or '').strip()
    search_q = (request.args.get('search') or '').strip().lower()
    category_q = (request.args.get('category') or '').strip()
    urgent_only = (request.args.get('urgent_only') or '').strip().lower() in ('1', 'true', 'yes')
    sort_by = (request.args.get('sort') or 'nearest').strip().lower()
    raw_rad = request.args.get('radius_km')
    try:
        radius_km = 150.0 if raw_rad in (None, '') else float(raw_rad)
    except (ValueError, TypeError):
        radius_km = 150.0
    try:
        lat_param = float(request.args.get('lat')) if request.args.get('lat') not in (None, '') else None
        lng_param = float(request.args.get('lng')) if request.args.get('lng') not in (None, '') else None
    except (ValueError, TypeError):
        lat_param, lng_param = None, None

    # Use explicit Live GPS or selected district cleanly without user's home location overriding it
    is_gps = False
    nearest_gps_district = None
    if lat_param is not None and lng_param is not None:
        nearest_gps_district, _, _ = resolve_nearest_tn_district(lat_param, lng_param)
        c_lat, c_lng = lat_param, lng_param
        resolved_hub = f"GPS • {nearest_gps_district}"
        is_gps = True
    elif district_param:
        c_lat, c_lng, resolved_hub = get_coordinates_for_location('', district_param)
    else:
        c_lat, c_lng, resolved_hub = get_coordinates_for_location(g.user.get('location') or '', g.user.get('district') or 'Coimbatore')

    conn = get_db()
    cursor = conn.cursor()

    # 1. Fetch active farmers with combined listings + rescue_products counts & ratings
    cursor.execute("""
        SELECT u.id, u.name, u.phone, u.email, u.location, u.district,
               u.is_verified_seller, u.verification_status, u.seller_auth_id,
               (
                   (SELECT COUNT(*) FROM listings l WHERE l.farmer_id = u.id AND l.status = 'Available') +
                   (SELECT COUNT(*) FROM rescue_products rp WHERE rp.farmer_id = u.id AND rp.status IN ('Available', 'Partially Reserved'))
               ) AS active_lots,
               (SELECT COUNT(*) FROM listings l WHERE l.farmer_id = u.id AND l.status = 'Available' AND l.urgency_level = 'Urgent Sale') AS urgent_lots,
               (SELECT COALESCE(AVG(br.rating), 4.8) FROM buyer_reviews br WHERE br.farmer_id = u.id) AS avg_rating,
               (SELECT COUNT(*) FROM buyer_reviews br WHERE br.farmer_id = u.id) AS review_count,
               (SELECT GROUP_CONCAT(DISTINCT l.crop_name) FROM listings l WHERE l.farmer_id = u.id AND l.status = 'Available') AS top_crops,
               (SELECT sv.farm_name FROM seller_verifications sv WHERE sv.farmer_id = u.id ORDER BY sv.id DESC LIMIT 1) AS farm_name,
               (SELECT sv.farm_lat FROM seller_verifications sv WHERE sv.farmer_id = u.id ORDER BY sv.id DESC LIMIT 1) AS farm_lat,
               (SELECT sv.farm_lng FROM seller_verifications sv WHERE sv.farmer_id = u.id ORDER BY sv.id DESC LIMIT 1) AS farm_lng,
               (SELECT sv.trust_score FROM seller_verifications sv WHERE sv.farmer_id = u.id ORDER BY sv.id DESC LIMIT 1) AS trust_score
        FROM users u
        WHERE u.role = 'farmer' AND u.is_active = 1
    """)
    farmer_rows = cursor.fetchall()

    # Pre-index each farmer's closest active product location so farmers selling in a district always appear nearby
    products_all_for_center = _merge_nearby_products(
        cursor, c_lat, c_lng, 0,
        search_q='', category_q='', urgent_only=False, sort_by='nearest'
    )
    farmer_closest_prod = {}
    for p in products_all_for_center:
        fid = p.get('farmer_id')
        if fid and fid not in farmer_closest_prod:
            farmer_closest_prod[fid] = p

    farmers = []
    for row in farmer_rows:
        f = dict(row)
        f_lat = f.get('farm_lat')
        f_lng = f.get('farm_lng')
        if f_lat is None or f_lng is None:
            f_lat, f_lng, f_hub = get_coordinates_for_location(f.get('location') or '', f.get('district') or '')
            if not f.get('district'):
                f['district'] = f_hub
        dist_info = calculate_haversine_distance(c_lat, c_lng, f_lat, f_lng)
        dkm = float(dist_info.get('distance_km', 0))
        # If the farmer has an active listing closer to the searched district, use that farm-lot distance
        cp = farmer_closest_prod.get(f['id'])
        if cp and cp['distance_km'] < dkm:
            dkm = cp['distance_km']
            dist_info = {'distance_km': dkm, 'transit_text': cp['transit_text']}
            f_lat, f_lng = cp['lat'], cp['lng']
            f['district'] = cp.get('district') or f.get('district')
        if radius_km > 0 and dkm > radius_km:
            continue
        if search_q:
            hay = f"{f.get('name','')} {f.get('farm_name','')} {f.get('district','')} {f.get('location','')} {f.get('top_crops','')}".lower()
            if search_q not in hay:
                continue
        f['distance_km'] = dkm
        f['transit_text'] = dist_info.get('transit_text', 'Same locality')
        f['lat'] = f_lat
        f['lng'] = f_lng
        f['avg_rating'] = round(float(f.get('avg_rating') or 4.8), 1)
        f['top_crops_list'] = [c.strip() for c in str(f.get('top_crops') or '').split(',') if c.strip()][:4]
        farmers.append(f)
    farmers.sort(key=lambda x: (x['distance_km'], -(1 if x.get('is_verified_seller') else 0), -int(x.get('active_lots') or 0)))

    # 2. Merged Nearby Products (listings + rescue_products) sorted by distance
    products = _merge_nearby_products(
        cursor, c_lat, c_lng, radius_km,
        search_q=search_q, category_q=category_q, urgent_only=urgent_only, sort_by=sort_by
    )
    conn.close()

    return jsonify({
        'success': True,
        'center': {
            'district': resolved_hub,
            'nearest_district': nearest_gps_district or resolved_hub,
            'is_gps': is_gps,
            'lat': c_lat,
            'lng': c_lng
        },
        'radius_km': radius_km,
        'farmers': farmers[:60],
        'products': products[:80],
        'districts': sorted(list(TN_DISTRICT_COORDINATES.keys())),
    }), 200


@app.route('/api/mobile/nearby/seller', methods=['GET'])
def api_mobile_nearby_seller():
    """Return Nearby Buyers, Active Buyer Requirements, and ALL Local Products sorted by distance for Farmers/Sellers."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401

    district_param = (request.args.get('district') or '').strip()
    search_q = (request.args.get('search') or '').strip().lower()
    category_q = (request.args.get('category') or '').strip()
    only_mine = (request.args.get('only_mine') or '').strip().lower() in ('1', 'true', 'yes')
    sort_by = (request.args.get('sort') or 'mine_first').strip().lower()
    raw_rad = request.args.get('radius_km')
    try:
        radius_km = 150.0 if raw_rad in (None, '') else float(raw_rad)
    except (ValueError, TypeError):
        radius_km = 150.0
    try:
        lat_param = float(request.args.get('lat')) if request.args.get('lat') not in (None, '') else None
        lng_param = float(request.args.get('lng')) if request.args.get('lng') not in (None, '') else None
    except (ValueError, TypeError):
        lat_param, lng_param = None, None

    # Use explicit Live GPS or selected district cleanly without user's home location overriding it
    is_gps = False
    nearest_gps_district = None
    if lat_param is not None and lng_param is not None:
        nearest_gps_district, _, _ = resolve_nearest_tn_district(lat_param, lng_param)
        c_lat, c_lng = lat_param, lng_param
        resolved_hub = f"GPS • {nearest_gps_district}"
        is_gps = True
    elif district_param:
        c_lat, c_lng, resolved_hub = get_coordinates_for_location('', district_param)
    else:
        c_lat, c_lng, resolved_hub = get_coordinates_for_location(g.user.get('location') or '', g.user.get('district') or 'Coimbatore')

    conn = get_db()
    cursor = conn.cursor()

    # 1. Nearby Buyers sorted by distance (with Active + Open requirement counts)
    cursor.execute("""
        SELECT u.id, u.name, u.phone, u.email, u.location, u.district,
               COALESCE(
                   NULLIF(TRIM(u.user_type), ''),
                   (SELECT br.business_type FROM buyer_requirements br WHERE br.buyer_id = u.id ORDER BY br.id DESC LIMIT 1),
                   'Procurement Buyer'
               ) AS user_type,
               (SELECT COUNT(*) FROM buyer_requirements br WHERE br.buyer_id = u.id AND br.status IN ('Active', 'Open')) AS open_needs,
               (SELECT COUNT(*) FROM enquiries e WHERE e.buyer_id = u.id) AS total_orders
        FROM users u
        WHERE u.role = 'buyer' AND u.is_active = 1
    """)
    buyers = []
    for row in cursor.fetchall():
        b = dict(row)
        b_lat, b_lng, b_hub = get_coordinates_for_location(b.get('location') or '', b.get('district') or '')
        if not b.get('district'):
            b['district'] = b_hub
        dist_info = calculate_haversine_distance(c_lat, c_lng, b_lat, b_lng)
        dkm = float(dist_info.get('distance_km', 0))
        if radius_km > 0 and dkm > radius_km:
            continue
        if search_q:
            hay = f"{b.get('name','')} {b.get('user_type','')} {b.get('district','')} {b.get('location','')}".lower()
            if search_q not in hay:
                continue
        b['distance_km'] = dkm
        b['transit_text'] = dist_info.get('transit_text', 'Same locality')
        b['lat'] = b_lat
        b['lng'] = b_lng
        b['user_type'] = normalize_buyer_type(b.get('user_type')) or b.get('user_type')
        buyers.append(b)
    buyers.sort(key=lambda x: (x['distance_km'], -int(x.get('open_needs') or 0), -int(x.get('total_orders') or 0)))

    # 2. Nearby Active Buyer Requirements (Direct Local Demand)
    cursor.execute("""
        SELECT br.*, u.name AS registered_buyer_name, u.phone AS buyer_phone,
               u.district AS buyer_district, u.user_type AS buyer_type
        FROM buyer_requirements br
        LEFT JOIN users u ON br.buyer_id = u.id
        WHERE br.status IN ('Active', 'Open')
        ORDER BY br.created_at DESC
        LIMIT 80
    """)
    requirements = []
    for row in cursor.fetchall():
        req = dict(row)
        r_dist = req.get('district') or req.get('buyer_district') or ''
        r_town = req.get('village_town') or ''
        r_lat, r_lng, _ = get_coordinates_for_location(r_town, r_dist)
        dist_info = calculate_haversine_distance(c_lat, c_lng, r_lat, r_lng)
        dkm = float(dist_info.get('distance_km', 0))
        if radius_km > 0 and dkm > radius_km:
            continue
        if search_q:
            hay = f"{req.get('crop_name','')} {req.get('buyer_name','')} {req.get('registered_buyer_name','')} {r_dist} {r_town}".lower()
            if search_q not in hay:
                continue
        req['buyer_name'] = req.get('buyer_name') or req.get('registered_buyer_name') or 'Buyer'
        req['business_type'] = normalize_buyer_type(req.get('business_type') or req.get('buyer_type')) or 'Commercial Buyer'
        req['distance_km'] = dkm
        req['transit_text'] = dist_info.get('transit_text', 'Same locality')
        requirements.append(req)
    requirements.sort(key=lambda x: x['distance_km'])

    # 3. Merged Nearby Local Market Products (listings + rescue_products, farmer's own + local market)
    products = _merge_nearby_products(
        cursor, c_lat, c_lng, radius_km,
        search_q=search_q, category_q=category_q, sort_by=sort_by, my_farmer_id=g.user['id']
    )
    if only_mine:
        products = [p for p in products if p.get('is_mine')]
    conn.close()

    return jsonify({
        'success': True,
        'center': {
            'district': resolved_hub,
            'nearest_district': nearest_gps_district or resolved_hub,
            'is_gps': is_gps,
            'lat': c_lat,
            'lng': c_lng
        },
        'radius_km': radius_km,
        'buyers': buyers[:60],
        'requirements': requirements[:60],
        'products': products[:80],
        'districts': sorted(list(TN_DISTRICT_COORDINATES.keys())),
    }), 200

@app.route('/api/mobile/analytics', methods=['GET'])
def api_mobile_analytics():
    """Live Produce Waste Prevention & Rescue Impact Analytics for React Native."""
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) FROM listings")
    total_listings = cursor.fetchone()[0] or 0

    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available'")
    active_listings = cursor.fetchone()[0] or 0

    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available' AND urgency_level = 'Urgent Sale'")
    urgent_listings = cursor.fetchone()[0] or 0

    cursor.execute("SELECT COUNT(*), COALESCE(SUM(quantity), 0), COALESCE(SUM(quantity * price_per_unit), 0) FROM listings WHERE rescued_from_waste = 1 OR status = 'Sold'")
    rescued_row = cursor.fetchone()
    rescued_lots = rescued_row[0] or 0
    rescued_kg = float(rescued_row[1] or 0)
    rescued_value = float(rescued_row[2] or 0)

    cursor.execute("SELECT COUNT(*), COALESCE(SUM(requested_quantity), 0), COALESCE(SUM(total_price), 0) FROM enquiries WHERE status IN ('Confirmed', 'Delivered', 'Completed', 'Accepted')")
    ord_row = cursor.fetchone()
    completed_orders = ord_row[0] or 0
    ordered_kg = float(ord_row[1] or 0)
    ordered_value = float(ord_row[2] or 0)

    total_kg_saved = round(rescued_kg + ordered_kg, 1)
    total_value_saved = round(rescued_value + ordered_value, 0)
    co2_prevented_kg = round(total_kg_saved * 2.5, 1)

    cursor.execute("""
        SELECT category, COUNT(*) AS lots, COALESCE(SUM(quantity), 0) AS qty
        FROM listings
        GROUP BY category
        ORDER BY lots DESC
        LIMIT 8
    """)
    categories = [dict(r) for r in cursor.fetchall()]

    cursor.execute("""
        SELECT district, COUNT(*) AS lots, COALESCE(SUM(quantity), 0) AS qty
        FROM listings
        WHERE district IS NOT NULL AND district != ''
        GROUP BY district
        ORDER BY lots DESC
        LIMIT 10
    """)
    districts = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'farmer'")
    farmers_count = cursor.fetchone()[0] or 0
    cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'buyer'")
    buyers_count = cursor.fetchone()[0] or 0
    conn.close()

    return jsonify({
        'success': True,
        'summary': {
            'total_listings': total_listings,
            'active_listings': active_listings,
            'urgent_listings': urgent_listings,
            'rescued_lots': rescued_lots,
            'completed_orders': completed_orders,
            'total_kg_saved': total_kg_saved,
            'total_value_saved': total_value_saved,
            'co2_prevented_kg': co2_prevented_kg,
            'farmers_count': farmers_count,
            'buyers_count': buyers_count
        },
        'categories': categories,
        'districts': districts
    }), 200

@app.route('/api/mobile/buyers-directory', methods=['GET'])
def api_mobile_buyers_directory():
    """Directory of Tamil Nadu buyers + active procurement requirements with full multi-field filtering for React Native."""
    q = (request.args.get('q') or '').strip().lower()
    district = (request.args.get('district') or '').strip()
    if district.lower() == 'all':
        district = ''
    buyer_type = (request.args.get('buyer_type') or '').strip()
    if buyer_type.lower() == 'all':
        buyer_type = ''
    min_qty = (request.args.get('min_qty') or '').strip()
    max_qty = (request.args.get('max_qty') or '').strip()
    min_price = (request.args.get('min_price') or '').strip()
    max_price = (request.args.get('max_price') or '').strip()

    min_q_val, max_q_val = _parse_range_pair(min_qty, max_qty)
    min_p_val, max_p_val = _parse_range_pair(min_price, max_price)

    conn = get_db()
    cursor = conn.cursor()

    # 1. Active Buyer Procurement Requirements (matching Smart Buyer Matching on Web)
    cursor.execute("""
        SELECT r.*, u.name AS registered_buyer_name, u.email AS buyer_email,
               u.phone AS buyer_phone_user, u.user_type AS buyer_user_type
        FROM buyer_requirements r
        JOIN users u ON r.buyer_id = u.id
        WHERE r.status IN ('Active', 'Open') AND u.is_active = 1
        ORDER BY r.created_at DESC
    """)
    all_reqs = [dict(r) for r in cursor.fetchall()]

    base_reqs = []
    for r in all_reqs:
        r['canonical_business_type'] = normalize_buyer_type(r.get('business_type') or r.get('buyer_user_type'))
        if district and not _district_matches(r.get('district'), district) and not _district_matches(r.get('village_town'), district):
            continue
        if q:
            hay = " ".join(str(r.get(k) or '') for k in ('crop_name', 'notes', 'village_town', 'district', 'buyer_name', 'registered_buyer_name', 'business_type')).lower()
            if q not in hay:
                continue
        qty_num = float(r.get('required_quantity') or 0)
        if min_q_val is not None and qty_num < min_q_val:
            continue
        if max_q_val is not None and qty_num > max_q_val:
            continue
        price_num = float(r.get('target_price') or 0)
        if min_p_val is not None and price_num < min_p_val:
            continue
        if max_p_val is not None and (price_num <= 0 or price_num > max_p_val):
            continue
        base_reqs.append(r)

    type_counts = {bt: 0 for bt in BUYER_TYPES}
    for r in base_reqs:
        c = r['canonical_business_type']
        if c in type_counts:
            type_counts[c] += 1

    filtered_reqs = [
        r for r in base_reqs
        if match_buyer_type(r.get('business_type') or r.get('buyer_user_type'), buyer_type)
    ]

    # 2. Registered Buyers Directory (with synonym-aware buyer_type & district matching; enrich type from requirements)
    cursor.execute("""
        SELECT u.id, u.name, u.email, u.phone, u.location, u.district,
               COALESCE(
                   NULLIF(TRIM(u.user_type), ''),
                   (SELECT br.business_type FROM buyer_requirements br WHERE br.buyer_id = u.id ORDER BY br.id DESC LIMIT 1),
                   ''
               ) AS buyer_type,
               u.created_at
        FROM users u
        WHERE u.role = 'buyer' AND u.is_active = 1
        ORDER BY (CASE WHEN COALESCE(NULLIF(TRIM(u.user_type), ''), '') != '' THEN 0 ELSE 1 END), u.created_at DESC
    """)
    all_buyers = [dict(r) for r in cursor.fetchall()]
    conn.close()

    rows = []
    for b in all_buyers:
        if district and not _district_matches(b.get('district'), district) and not _district_matches(b.get('location'), district):
            continue
        if buyer_type and not match_buyer_type(b.get('buyer_type'), buyer_type):
            continue
        if q:
            hay = f"{b.get('name','')} {b.get('district','')} {b.get('location','')} {b.get('buyer_type','')}".lower()
            if q not in hay:
                continue
        b['buyer_type'] = normalize_buyer_type(b.get('buyer_type')) or b.get('buyer_type') or 'Buyer'
        rows.append(b)

    return jsonify({
        'success': True,
        'count': len(rows),
        'buyers': rows[:60],
        'requirements': filtered_reqs,
        'total_requirements': len(base_reqs),
        'type_counts': type_counts,
        'buyer_types': BUYER_TYPES,
    }), 200

@app.route('/api/mobile/admin/dashboard', methods=['GET'])
def api_mobile_admin_dashboard():
    """Complete Admin Command Center payload for React Native."""
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403

    base = _mobile_base_url()
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT id, name, email, phone, role, district, location, user_type AS buyer_type,
               is_active, email_verified, is_verified_seller, verification_status, created_at
        FROM users
        WHERE role != 'admin'
        ORDER BY created_at DESC LIMIT 100
    """)
    users = [dict(r) for r in cursor.fetchall()]

    cursor.execute("""
        SELECT id, crop_name, category, quantity, unit, price_per_unit, district,
               farmer_name, urgency_level, status, created_at
        FROM listings
        ORDER BY created_at DESC LIMIT 60
    """)
    listings = [dict(r) for r in cursor.fetchall()]

    cursor.execute("""
        SELECT e.id, e.listing_id, e.buyer_name, e.buyer_phone, e.requested_quantity,
               e.total_price, e.status, e.payment_status, e.created_at,
               l.crop_name, l.unit, l.farmer_name, l.district
        FROM enquiries e
        LEFT JOIN listings l ON e.listing_id = l.id
        ORDER BY e.created_at DESC LIMIT 60
    """)
    orders = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT id, action, details, user_email, created_at FROM activity_logs ORDER BY created_at DESC LIMIT 40")
    logs = [dict(r) for r in cursor.fetchall()]

    cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'farmer'")
    farmers_count = cursor.fetchone()[0] or 0
    cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'buyer'")
    buyers_count = cursor.fetchone()[0] or 0
    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available'")
    active_listings = cursor.fetchone()[0] or 0
    cursor.execute("SELECT COUNT(*) FROM listings WHERE status = 'Available' AND urgency_level = 'Urgent Sale'")
    urgent_listings = cursor.fetchone()[0] or 0
    cursor.execute("SELECT COUNT(*), COALESCE(SUM(total_price), 0) FROM enquiries")
    ord_agg = cursor.fetchone()
    total_orders = ord_agg[0] or 0
    total_revenue = float(ord_agg[1] or 0)
    cursor.execute("SELECT COUNT(*) FROM listings WHERE farmer_name LIKE '[DEMO]%'")
    demo_listings_count = cursor.fetchone()[0] or 0
    cursor.execute("SELECT * FROM direct_meetings ORDER BY id DESC LIMIT 50")
    all_meetings = [dict(r) for r in cursor.fetchall()]
    cursor.execute("SELECT * FROM direct_sales ORDER BY id DESC LIMIT 50")
    all_direct_sales = [dict(r) for r in cursor.fetchall()]
    conn.close()

    verifications_raw = get_all_seller_verifications('all')
    verifications = []
    for v in verifications_raw:
        vd = dict(v)
        doc_file = vd.get('document_file')
        if doc_file and (doc_file.startswith(('http://', 'https://')) or 'uploads/' in doc_file):
            vd['document_url'] = doc_file if doc_file.startswith(('http://', 'https://')) else f"{base}/static/{doc_file}"
        else:
            vd['document_url'] = None
        selfie_file = vd.get('selfie_proof_file')
        if selfie_file and (selfie_file.startswith(('http://', 'https://')) or 'uploads/' in selfie_file):
            vd['selfie_url'] = selfie_file if selfie_file.startswith(('http://', 'https://')) else f"{base}/static/{selfie_file}"
        else:
            vd['selfie_url'] = None
        verifications.append(vd)

    reviews = [dict(r) for r in get_all_buyer_reviews(limit=80)]
    pending_verifications = sum(
        1 for v in verifications if v.get('status') in ('Verification Pending', 'Pending Verification')
    )
    admin_payments = [dict(p) for p in get_admin_payments(limit=100)]
    refund_requests = [p for p in admin_payments if p.get('refund_status') == 'Requested']
    announcements = [dict(a) for a in get_all_broadcast_announcements(limit=100)]
    smtp_raw = email_service.get_smtp_config() or {}
    smtp_safe = {
        'smtp_server': smtp_raw.get('smtp_server', 'smtp.gmail.com'),
        'smtp_port': smtp_raw.get('smtp_port', 587),
        'smtp_username': smtp_raw.get('smtp_username', ''),
        'smtp_use_tls': bool(smtp_raw.get('smtp_use_tls', 1)),
        'smtp_sender_name': smtp_raw.get('smtp_sender_name', 'FarmFresh Rescue Admin'),
        'email_provider': smtp_raw.get('email_provider', 'auto'),
        'http_sender_email': smtp_raw.get('http_sender_email', ''),
        'password_configured': bool(smtp_raw.get('smtp_password')),
        'http_api_configured': bool(smtp_raw.get('http_email_api_key'))
    }
    razorpay_safe = {
        'key_id': get_razorpay_key_id() or '',
        'secret_configured': bool(get_razorpay_key_secret()),
        'webhook_configured': bool(get_razorpay_webhook_secret()),
        'mode': get_razorpay_mode()
    }

    return jsonify({
        'success': True,
        'admin': {
            'id': g.user['id'],
            'name': g.user['name'],
            'email': g.user['email'],
            'role': 'admin'
        },
        'stats': {
            'total_users': farmers_count + buyers_count,
            'farmers_count': farmers_count,
            'buyers_count': buyers_count,
            'active_listings': active_listings,
            'urgent_listings': urgent_listings,
            'total_orders': total_orders,
            'total_revenue': round(total_revenue, 0),
            'pending_verifications': pending_verifications,
            'total_reviews': len(reviews),
            'razorpay_mode': get_razorpay_mode(),
            'demo_listings_count': demo_listings_count,
            'pending_refunds': len(refund_requests),
            'active_announcements': sum(1 for a in announcements if a.get('is_active') == 1)
        },
        'users': users,
        'verifications': verifications,
        'listings': listings,
        'orders': orders,
        'reviews': reviews,
        'activity_logs': logs,
        'meetings': all_meetings,
        'direct_sales': all_direct_sales,
        'payments': admin_payments,
        'refund_requests': refund_requests,
        'announcements': announcements,
        'smtp_config': smtp_safe,
        'razorpay_config': razorpay_safe,
        'sent_emails': email_service.get_sent_emails(30),
        'email_logs': [dict(el) for el in get_recent_email_activity_logs(limit=30)]
    }), 200

@app.route('/api/mobile/admin/verifications/<int:verification_id>/review', methods=['POST'])
def api_mobile_admin_review_verification(verification_id):
    """Admin Approve or Reject a seller verification request from React Native."""
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403

    data = request.get_json(silent=True) or {}
    action = (data.get('action') or '').strip().lower()
    rejection_reason = (data.get('rejection_reason') or '').strip()
    if action not in ('approve', 'reject'):
        return jsonify({'success': False, 'error': 'Action must be approve or reject'}), 400
    if action == 'reject' and not rejection_reason:
        return jsonify({'success': False, 'error': 'Please provide a rejection reason'}), 400

    res = admin_review_seller_verification(
        verification_id=verification_id,
        admin_id=g.user['id'],
        action=action,
        rejection_reason=rejection_reason if action == 'reject' else None
    )
    ok, msg = res[0], res[1]
    if not ok:
        return jsonify({'success': False, 'error': msg}), 400

    # Notify seller
    try:
        conn = get_db()
        vrow = conn.execute("SELECT farmer_id, farm_name FROM seller_verifications WHERE id = ?", (verification_id,)).fetchone()
        conn.close()
        if vrow:
            if action == 'approve':
                create_notification(
                    vrow['farmer_id'],
                    "✅ Seller Account Verified!",
                    f"Congratulations! Your farm '{vrow['farm_name']}' is now Verified. Your Verified Seller badge is live!",
                    "status_change",
                    url_for('farmer_dashboard')
                )
            else:
                create_notification(
                    vrow['farmer_id'],
                    "⚠️ Seller Verification Rejected",
                    f"Your verification for '{vrow['farm_name']}' was rejected. Reason: {rejection_reason}",
                    "alert",
                    url_for('farmer_dashboard')
                )
    except Exception:
        pass

    log_activity(f"Admin {action.title()}d Verification #{verification_id}", msg)
    return jsonify({'success': True, 'message': msg}), 200

@app.route('/api/mobile/admin/users/<int:user_id>/toggle-active', methods=['POST'])
def api_mobile_admin_toggle_user(user_id):
    """Admin toggle active/suspended status for a Buyer or Farmer from React Native."""
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403

    conn = get_db()
    cursor = conn.cursor()
    user_row = cursor.execute("SELECT id, name, role, is_active FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user_row or user_row['role'] == 'admin':
        conn.close()
        return jsonify({'success': False, 'error': 'User not found or cannot modify admin'}), 404

    new_status = 0 if user_row['is_active'] == 1 else 1
    cursor.execute("UPDATE users SET is_active = ? WHERE id = ?", (new_status, user_id))
    conn.commit()
    conn.close()
    state_label = 'Activated' if new_status == 1 else 'Suspended'
    log_activity(f"User {state_label} (Mobile Admin)", f"{user_row['name']} ({user_row['role']}) set to {state_label}")
    return jsonify({'success': True, 'is_active': new_status, 'message': f"User {state_label}"}), 200

@app.route('/api/mobile/admin/reviews/<int:review_id>', methods=['DELETE'])
def api_mobile_admin_delete_review(review_id):
    """Admin delete an inappropriate buyer review from React Native."""
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403

    res = delete_buyer_review(review_id)
    ok, msg = res[0], res[1]
    if not ok:
        return jsonify({'success': False, 'error': msg}), 400
    log_activity(f"Deleted Review #{review_id} (Mobile Admin)", msg)
    return jsonify({'success': True, 'message': msg}), 200

@app.route('/api/mobile/admin/broadcast', methods=['POST'])
def api_mobile_admin_broadcast():
    """Admin Visual SMTP Email + In-App Notification Broadcast from React Native."""
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403

    data = request.get_json(silent=True) or {}
    audience = (data.get('target_audience') or 'both').strip().lower()
    subject = (data.get('subject') or '').strip()
    plain_message = (data.get('plain_message') or '').strip()
    headline = (data.get('headline') or subject).strip()
    email_theme = (data.get('email_theme') or 'auto').strip().lower()
    single_email = (data.get('single_email') or '').strip()

    if not subject or not plain_message:
        return jsonify({'success': False, 'error': 'Subject and message are required'}), 400
    if audience == 'single' and ('@' not in single_email):
        return jsonify({'success': False, 'error': 'Valid single recipient email is required'}), 400

    res = email_service.send_broadcast_communication(
        target_audience=audience,
        subject=subject,
        html_content='',
        single_email=single_email,
        base_url=_mobile_base_url(),
        plain_message=plain_message,
        email_theme=email_theme,
        headline=headline
    )
    ok, msg, sent_count, fail_count = res[0], res[1], res[2], res[3]
    return jsonify({
        'success': ok,
        'message': msg,
        'sent_count': sent_count,
        'fail_count': fail_count
    }), 200 if ok else 400

@app.route('/api/mobile/buyer/requirements', methods=['GET', 'POST'])
def api_mobile_buyer_requirements():
    """List or post Buyer Procurement Requirements from React Native."""
    if not g.user or g.user['role'] not in ('buyer', 'admin'):
        return jsonify({'success': False, 'error': 'Buyer authentication required'}), 403

    if request.method == 'GET':
        conn = get_db()
        rows = conn.execute(
            "SELECT * FROM buyer_requirements WHERE buyer_id = ? ORDER BY created_at DESC LIMIT 50",
            (g.user['id'],)
        ).fetchall()
        conn.close()
        return jsonify({'success': True, 'requirements': [dict(r) for r in rows]}), 200

    data = request.get_json(silent=True) or {}
    crop_name = (data.get('crop_name') or '').strip()
    category = (data.get('category') or 'Vegetables').strip()
    business_type = (data.get('business_type') or g.user.get('user_type') or 'Supermarkets').strip()
    unit = (data.get('unit') or 'kg').strip()
    district = (data.get('district') or g.user.get('district') or 'Chennai').strip()
    village_town = (data.get('village_town') or g.user.get('location') or district).strip()
    contact_phone = (data.get('contact_phone') or g.user.get('phone') or '').strip()
    notes = (data.get('notes') or '').strip()

    try:
        qty_val = float(data.get('required_quantity') or 0)
    except (ValueError, TypeError):
        qty_val = 0

    if not crop_name or qty_val <= 0 or not district:
        return jsonify({'success': False, 'error': 'Crop name, positive required quantity, and district are required.'}), 400

    target_price_val = None
    if data.get('target_price') not in (None, ''):
        try:
            target_price_val = float(data.get('target_price'))
        except (ValueError, TypeError):
            pass

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO buyer_requirements (
            buyer_id, buyer_name, business_type, crop_name, category,
            required_quantity, unit, target_price, village_town, district,
            state, contact_phone, notes, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Tamil Nadu', ?, ?, 'Active')
    """, (
        g.user['id'], g.user['name'], business_type, crop_name, category,
        qty_val, unit, target_price_val, village_town, district, contact_phone, notes
    ))
    new_id = cursor.lastrowid
    conn.commit()
    conn.close()

    log_activity("Buyer Requirement Posted (Mobile)", f"Requirement #{new_id}: {qty_val} {unit} of {crop_name} in {district}")
    return jsonify({'success': True, 'requirement_id': new_id, 'message': 'Requirement posted! Nearby farmers can now contact you.'}), 201

@app.route('/api/mobile/buyer/requirements/<int:req_id>', methods=['DELETE'])
def api_mobile_delete_buyer_requirement(req_id):
    """Delete a Buyer Procurement Requirement from React Native."""
    if not g.user or g.user['role'] not in ('buyer', 'admin'):
        return jsonify({'success': False, 'error': 'Buyer authentication required'}), 403

    conn = get_db()
    cursor = conn.cursor()
    row = cursor.execute("SELECT buyer_id FROM buyer_requirements WHERE id = ?", (req_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'success': False, 'error': 'Requirement not found'}), 404
    if row['buyer_id'] != g.user['id'] and g.user['role'] != 'admin':
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    cursor.execute("DELETE FROM buyer_requirements WHERE id = ?", (req_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'message': 'Requirement removed'}), 200

@app.route('/api/mobile/meetings/schedule', methods=['POST'])
def api_mobile_schedule_meeting():
    """Allow Buyer OR Farmer to schedule a direct Meet & Sell farm visit for ANY product (Rescue Product OR Regular/Urgent Listing)."""
    if not g.user or g.user['role'] not in ('buyer', 'farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Authentication required'}), 403

    data = request.get_json(silent=True) or {}
    try:
        product_id = int(data.get('product_id') or 0)
        listing_id = int(data.get('listing_id') or 0)
        qty_val = float(data.get('required_quantity') or 0)
        explicit_buyer_id = int(data.get('buyer_id') or 0)
    except (ValueError, TypeError):
        return jsonify({'success': False, 'error': 'Valid product or listing ID and quantity are required'}), 400

    proposed_date = (data.get('proposed_date') or '').strip()
    proposed_time = (data.get('proposed_time') or '10:00 AM').strip()
    meeting_location = (data.get('meeting_location') or 'Farm Gate').strip()
    buyer_notes = (data.get('buyer_notes') or data.get('notes') or '').strip()

    if (not product_id and not listing_id) or qty_val <= 0 or not proposed_date:
        return jsonify({'success': False, 'error': 'Product/Listing, positive quantity, and proposed date (YYYY-MM-DD) are required'}), 400

    # Determine buyer_id (if Farmer initiates a direct meeting, they select a registered buyer)
    if g.user['role'] == 'farmer':
        if not explicit_buyer_id:
            return jsonify({'success': False, 'error': 'Please select a buyer to schedule a direct meeting with'}), 400
        target_buyer_id = explicit_buyer_id
    else:
        target_buyer_id = explicit_buyer_id if (g.user['role'] == 'admin' and explicit_buyer_id) else g.user['id']

    # If listing_id provided (or product_id not in rescue_products), automatically resolve/create a rescue_products entry
    if listing_id and not product_id:
        conn = get_db()
        lrow = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        if not lrow:
            conn.close()
            return jsonify({'success': False, 'error': 'Produce listing not found'}), 404
        existing_rp = conn.execute(
            "SELECT id FROM rescue_products WHERE farmer_id = ? AND LOWER(product_name) = LOWER(?) LIMIT 1",
            (lrow['farmer_id'], lrow['crop_name'])
        ).fetchone()
        conn.close()
        if existing_rp:
            product_id = existing_rp['id']
        else:
            ok_rp, _, new_pid = create_rescue_product(
                farmer_id=lrow['farmer_id'],
                product_name=lrow['crop_name'],
                category=lrow['category'] or 'Vegetables',
                quantity=str(lrow['quantity'] or 50),
                original_price=str(lrow['original_price'] or round(float(lrow['price_per_unit'] or 20) * 1.3, 2)),
                rescue_price=str(lrow['price_per_unit'] or 20),
                harvest_date=str(lrow['harvest_date'] or date.today().strftime('%Y-%m-%d')),
                farm_location=lrow['village_town'] or lrow['district'] or 'Farm Gate',
                district=lrow['district'] or 'Coimbatore',
                pin_code=lrow['pin_code'] or '641001',
                description=lrow['description'] or f"Direct farm visit for {lrow['crop_name']}",
                quality_grade='Grade A',
                expiry_date=None,
                photo=lrow['photo'] or resolve_crop_photo(lrow['crop_name'], lrow['category'] or ''),
                additional_photos=[],
                whatsapp_number=lrow['whatsapp_number'] or lrow['farmer_phone'] or ''
            )
            if not ok_rp or not new_pid:
                return jsonify({'success': False, 'error': 'Could not prepare direct meeting for this listing'}), 400
            product_id = new_pid

    res = create_direct_meeting(
        buyer_id=target_buyer_id,
        product_id=product_id,
        required_quantity=qty_val,
        proposed_date=proposed_date,
        proposed_time=proposed_time,
        meeting_location=meeting_location,
        buyer_notes=buyer_notes if g.user['role'] != 'farmer' else f"[Farmer Invite] {buyer_notes}".strip()
    )
    ok, msg = res[0], res[1]
    meeting_raw = res[2] if len(res) > 2 else None
    meeting_id = meeting_raw.get('id') if isinstance(meeting_raw, dict) else meeting_raw
    if not ok:
        return jsonify({'success': False, 'error': msg}), 400

    # If Farmer initiated the meeting, also notify the Buyer immediately
    if g.user['role'] == 'farmer' and target_buyer_id:
        try:
            prod_label = (meeting_raw.get('product_name') if isinstance(meeting_raw, dict) else None) or 'Fresh Produce'
            create_notification(
                target_buyer_id,
                f"🤝 Farmer {g.user['name']} invited you to a Direct Meeting for {prod_label} on {proposed_date} at {proposed_time} ({meeting_location}).",
                "info"
            )
        except Exception:
            pass

    return jsonify({'success': True, 'message': msg, 'meeting_id': meeting_id, 'meeting': meeting_raw if isinstance(meeting_raw, dict) else None, 'product_id': product_id}), 201


# ==========================================
# Full Web-Parity Mobile API Endpoints
# ==========================================

@app.route('/api/mobile/profile', methods=['GET', 'PUT'])
def api_mobile_profile():
    """Fetch or update authenticated user's profile & password from React Native."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401

    user_id = g.user['id']
    conn = get_db()
    cursor = conn.cursor()

    if request.method == 'PUT':
        data = request.get_json(silent=True) or {}
        action = (data.get('action') or 'update_profile').strip()

        if action == 'change_password':
            current_pw = data.get('current_password', '')
            new_pw = data.get('new_password', '')
            confirm_pw = data.get('confirm_password', new_pw)
            row = cursor.execute("SELECT password_hash FROM users WHERE id = ?", (user_id,)).fetchone()
            if not row or not auth_service.verify_password(current_pw, row['password_hash']):
                conn.close()
                return jsonify({'success': False, 'error': 'Current password is incorrect'}), 400
            if len(new_pw) < 6:
                conn.close()
                return jsonify({'success': False, 'error': 'New password must be at least 6 characters'}), 400
            if new_pw != confirm_pw:
                conn.close()
                return jsonify({'success': False, 'error': 'Passwords do not match'}), 400
            cursor.execute("UPDATE users SET password_hash = ? WHERE id = ?", (auth_service.hash_password(new_pw), user_id))
            conn.commit()
            conn.close()
            return jsonify({'success': True, 'message': 'Password updated successfully'}), 200

        name = (data.get('name') or '').strip()
        phone = (data.get('phone') or '').strip()
        location = (data.get('location') or '').strip()
        district = (data.get('district') or '').strip()
        pin_code = (data.get('pin_code') or '').strip()

        if not name:
            conn.close()
            return jsonify({'success': False, 'error': 'Name cannot be empty'}), 400

        clean_phone = re.sub(r'[\s\-\+]', '', phone)
        if clean_phone and len(clean_phone) > 10 and clean_phone.startswith('91'):
            clean_phone = clean_phone[2:]
        if clean_phone and (len(clean_phone) != 10 or not clean_phone.isdigit()):
            conn.close()
            return jsonify({'success': False, 'error': 'Enter a valid 10-digit mobile number'}), 400

        cursor.execute("""
            UPDATE users SET name = ?, phone = ?, location = ?, district = ?, pin_code = ?
            WHERE id = ?
        """, (name, clean_phone or phone, location, district, pin_code, user_id))
        if g.user['role'] == 'farmer':
            cursor.execute("""
                UPDATE listings SET farmer_name = ?, farmer_phone = ?, village_town = ?, district = ?
                WHERE farmer_id = ?
            """, (name, clean_phone or phone, location, district, user_id))
        conn.commit()
        updated = cursor.execute(
            "SELECT id, name, email, phone, role, location, district, pin_code, user_type, email_verified, is_verified_seller, verification_status, created_at FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()
        conn.close()
        return jsonify({'success': True, 'message': 'Profile updated successfully', 'user': dict(updated)}), 200

    user_row = cursor.execute(
        "SELECT id, name, email, phone, role, location, district, pin_code, user_type, email_verified, is_verified_seller, verification_status, created_at FROM users WHERE id = ?",
        (user_id,)
    ).fetchone()
    stats = {}
    if g.user['role'] == 'farmer':
        stats['total_listings'] = cursor.execute("SELECT COUNT(*) FROM listings WHERE farmer_id = ?", (user_id,)).fetchone()[0]
        stats['active_listings'] = cursor.execute("SELECT COUNT(*) FROM listings WHERE farmer_id = ? AND status = 'Available'", (user_id,)).fetchone()[0]
        stats['total_orders'] = cursor.execute("SELECT COUNT(*) FROM enquiries e JOIN listings l ON e.listing_id = l.id WHERE l.farmer_id = ?", (user_id,)).fetchone()[0]
        stats['completed_orders'] = cursor.execute("SELECT COUNT(*) FROM enquiries e JOIN listings l ON e.listing_id = l.id WHERE l.farmer_id = ? AND e.status IN ('Completed', 'Delivered')", (user_id,)).fetchone()[0]
    elif g.user['role'] == 'buyer':
        stats['total_orders'] = cursor.execute("SELECT COUNT(*) FROM enquiries WHERE buyer_id = ?", (user_id,)).fetchone()[0]
        stats['completed_orders'] = cursor.execute("SELECT COUNT(*) FROM enquiries WHERE buyer_id = ? AND status IN ('Completed', 'Delivered')", (user_id,)).fetchone()[0]
        stats['posted_requirements'] = cursor.execute("SELECT COUNT(*) FROM buyer_requirements WHERE buyer_id = ?", (user_id,)).fetchone()[0]
    else:
        stats['total_users'] = cursor.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        stats['total_listings'] = cursor.execute("SELECT COUNT(*) FROM listings").fetchone()[0]
    conn.close()
    return jsonify({'success': True, 'user': dict(user_row), 'stats': stats, 'districts': TN_DISTRICTS}), 200


@app.route('/api/mobile/auth/resend-verification', methods=['POST'])
def api_mobile_resend_verification():
    """Resend account email verification link."""
    data = request.get_json(silent=True) or {}
    email_val = (data.get('email') or (g.user.get('email') if g.user else '') or '').strip().lower()
    if not email_val or '@' not in email_val:
        return jsonify({'success': False, 'error': 'Valid email is required'}), 400
    user = auth_service.get_user_by_email(email_val)
    if not user:
        return jsonify({'success': True, 'message': 'If the email is registered, a verification link has been sent.'}), 200
    if user.get('email_verified') == 1:
        return jsonify({'success': True, 'message': 'This email is already verified.'}), 200
    token = generate_user_email_verification_token(user['id'])
    if not token:
        return jsonify({'success': False, 'error': 'Could not generate verification token'}), 500
    ok, msg = email_service.send_verification_email(user['email'], user['name'], token, base_url=_mobile_base_url())
    return jsonify({'success': True, 'message': msg or 'Verification email sent.'}), 200


@app.route('/api/mobile/webview-bridge', methods=['GET'])
def api_mobile_webview_bridge():
    """Authenticate an in-app WebView session for web-only flows such as Razorpay Standard Checkout."""
    token = (request.args.get('token') or '').strip()
    next_path = (request.args.get('next') or '/').strip()
    if not next_path.startswith('/') or next_path.startswith('//'):
        next_path = '/'
    payload = auth_service.decode_jwt_token(token)
    if not payload or 'user_id' not in payload:
        return redirect(next_path)
    user = auth_service.get_user_by_id(payload['user_id'])
    if not user or user.get('is_active') != 1:
        return redirect(next_path)
    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_role'] = user['role']
    resp = make_response(redirect(next_path))
    resp.set_cookie('farmfresh_auth_token', token, httponly=True, samesite='Lax', max_age=7 * 24 * 3600)
    return resp


@app.route('/api/mobile/upload-image', methods=['POST'])
def api_mobile_upload_image():
    """Upload a base64 or multipart image from mobile (chat, listings, rescue products)."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    saved = None
    if 'photo' in request.files:
        saved = validate_and_save_image(request.files['photo'])
    else:
        data = request.get_json(silent=True) or {}
        prefix = re.sub(r'[^a-zA-Z0-9_-]', '', data.get('prefix') or 'mobile')[:16] or 'mobile'
        saved = save_base64_image(data.get('image_base64'), prefix=prefix)
    if not saved:
        return jsonify({'success': False, 'error': 'Valid image (JPG/PNG/WEBP under 3MB) required'}), 400
    return jsonify({
        'success': True,
        'filename': saved,
        'url': f"{_mobile_base_url()}/static/uploads/{saved}"
    }), 201


@app.route('/api/mobile/quality-grading/history', methods=['GET'])
def api_mobile_quality_history():
    """Return recent AI quality inspections for the authenticated farmer."""
    if not g.user:
        return jsonify({'success': True, 'inspections': []}), 200
    inspections = get_farmer_quality_inspections(g.user['id'], limit=10)
    base = _mobile_base_url()
    items = []
    for ins in inspections:
        d = dict(ins)
        if d.get('image_filename'):
            d['photo_url'] = f"{base}/static/uploads/{d['image_filename']}"
        items.append(d)
    return jsonify({'success': True, 'inspections': items}), 200


@app.route('/api/mobile/weather-alerts', methods=['GET'])
def api_mobile_weather_alerts():
    """Return Tamil Nadu agro-weather alerts with optional district filter."""
    district = (request.args.get('district') or '').strip() or None
    alerts = get_weather_alerts(district=district)
    return jsonify({
        'success': True,
        'alerts': [dict(a) if not isinstance(a, dict) else a for a in alerts],
        'districts': TN_DISTRICTS
    }), 200


@app.route('/api/mobile/live-map', methods=['GET'])
def api_mobile_live_map():
    """Return geo-coordinates of available farm listings and active buyers across Tamil Nadu."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT l.id, l.farmer_id, l.crop_name, l.category, l.quantity, l.unit,
               l.price_per_unit, l.urgency_level, l.village_town, l.district,
               l.farmer_name, l.photo
        FROM listings l
        WHERE l.status = 'Available'
        ORDER BY l.created_at DESC
        LIMIT 80
    """)
    base = _mobile_base_url()
    farmer_markers = []
    for item in cursor.fetchall():
        f_dict = dict(item)
        lat, lng, hub = get_coordinates_for_location(item['village_town'], item['district'])
        f_dict['lat'] = lat
        f_dict['lng'] = lng
        f_dict['hub'] = hub
        pf = f_dict.get('photo') or resolve_crop_photo(f_dict.get('crop_name', ''), f_dict.get('category', ''))
        f_dict['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"
        farmer_markers.append(f_dict)

    cursor.execute("""
        SELECT u.id, u.name, u.role, u.location, u.district, u.user_type,
               (SELECT crop_name FROM buyer_requirements WHERE buyer_id = u.id AND status = 'Active' LIMIT 1) AS requirement_crop,
               (SELECT required_quantity || ' ' || unit FROM buyer_requirements WHERE buyer_id = u.id AND status = 'Active' LIMIT 1) AS requirement_qty
        FROM users u
        WHERE u.role = 'buyer' AND u.is_active = 1
        LIMIT 50
    """)
    buyer_markers = []
    for b in cursor.fetchall():
        b_dict = dict(b)
        b_lat, b_lng, b_hub = get_coordinates_for_location(b['location'], b['district'])
        b_dict['lat'] = b_lat
        b_dict['lng'] = b_lng
        b_dict['hub'] = b_hub
        buyer_markers.append(b_dict)
    conn.close()

    return jsonify({
        'success': True,
        'farmers': farmer_markers,
        'buyers': buyer_markers,
        'districts': sorted(list(set(TN_DISTRICT_COORDINATES.keys())))
    }), 200


@app.route('/api/mobile/trace/<int:listing_id>', methods=['GET'])
def api_mobile_trace_passport(listing_id):
    """Return farm-to-buyer traceability passport data & QR URL for a listing."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT l.*, u.name AS grower_name, u.phone AS grower_phone, u.location AS grower_loc,
               COALESCE(u.is_verified_seller, 0) AS is_verified_seller
        FROM listings l
        JOIN users u ON l.farmer_id = u.id
        WHERE l.id = ?
    """, (listing_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return jsonify({'success': False, 'error': 'Traceability passport not found'}), 404
    item = _serialize_mobile_listing(row)
    base = _mobile_base_url()
    item['grower_name'] = row['grower_name']
    item['grower_phone'] = row['grower_phone']
    item['grower_loc'] = row['grower_loc']
    item['is_verified_seller'] = row['is_verified_seller']
    item['qr_url'] = f"{base}/qr/{listing_id}"
    item['trace_url'] = f"{base}/trace/{listing_id}"
    return jsonify({'success': True, 'passport': item}), 200


@app.route('/api/mobile/order/<int:order_id>/track', methods=['GET'])
def api_mobile_track_order(order_id):
    """Return full 11-stage order tracking timeline, coordinates, payment & handover info."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, l.crop_name, l.quantity AS stock_qty, l.unit, l.price_per_unit,
               l.village_town AS farm_village, l.district AS farm_district,
               l.farmer_name, l.farmer_phone, l.whatsapp_number, l.photo AS crop_photo,
               l.farmer_id,
               fo.offer_code, fo.counter_price, fo.counter_quantity, fo.harvest_date AS offer_harvest_date,
               fo.quality_description AS offer_quality_desc, fo.notes AS offer_notes
        FROM enquiries e
        JOIN listings l ON e.listing_id = l.id
        LEFT JOIN farmer_offers fo ON e.offer_id = fo.id
        WHERE e.id = ?
    """, (order_id,))
    order_row = cursor.fetchone()
    if not order_row:
        conn.close()
        return jsonify({'success': False, 'error': 'Order not found'}), 404

    order = dict(order_row)
    is_farmer = (order['farmer_id'] == g.user['id'])
    is_buyer = (order['buyer_id'] == g.user['id'] or order.get('buyer_email') == g.user['email'])
    is_admin = (g.user['role'] == 'admin')
    if not (is_farmer or is_buyer or is_admin):
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403

    if not order.get('handover_otp') or not order.get('handover_qr_token'):
        import random as _rnd
        new_otp = order.get('handover_otp') or f"{_rnd.randint(100000, 999999)}"
        new_qr = order.get('handover_qr_token') or str(uuid.uuid4())
        cursor.execute("UPDATE enquiries SET handover_otp = ?, handover_qr_token = ? WHERE id = ?", (new_otp, new_qr, order_id))
        conn.commit()
        order['handover_otp'] = new_otp
        order['handover_qr_token'] = new_qr

    f_lat, f_lng, f_hub = get_coordinates_for_location(order['farm_village'], order['farm_district'])
    b_district = order['farm_district']
    b_user = cursor.execute("SELECT location FROM users WHERE id = ?", (order['buyer_id'],)).fetchone()
    if b_user and b_user['location']:
        b_district = b_user['location']
    b_lat, b_lng, b_hub = get_coordinates_for_location(b_district)
    conn.close()

    distance_info = calculate_haversine_distance(f_lat, f_lng, b_lat, b_lng)
    timeline = [dict(t_row) for t_row in get_order_timeline(order_id)]
    payment = get_payment_by_order_id(order_id)
    stage_timeline = build_11_stage_timeline(order, timeline)
    base = _mobile_base_url()
    pf = order.get('crop_photo') or resolve_crop_photo(order.get('crop_name', ''), '')
    order['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"

    # Only share handover_otp with buyer or admin (farmer enters it from buyer to verify handover)
    if is_farmer and not is_admin:
        order.pop('handover_otp', None)

    return jsonify({
        'success': True,
        'order': order,
        'farm_coords': {'lat': f_lat, 'lng': f_lng, 'hub': f_hub},
        'buyer_coords': {'lat': b_lat, 'lng': b_lng, 'hub': b_hub},
        'distance_info': distance_info,
        'timeline': timeline,
        'stage_timeline': stage_timeline,
        'payment': dict(payment) if payment else None,
        'is_farmer': is_farmer,
        'is_buyer': is_buyer,
        'is_admin': is_admin
    }), 200


@app.route('/api/mobile/order/<int:order_id>/cancel', methods=['POST'])
def api_mobile_cancel_order(order_id):
    """Cancel a pending order from mobile."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    conn = get_db()
    cursor = conn.cursor()
    order = cursor.execute("""
        SELECT e.*, l.farmer_id, l.crop_name
        FROM enquiries e JOIN listings l ON e.listing_id = l.id
        WHERE e.id = ?
    """, (order_id,)).fetchone()
    if not order:
        conn.close()
        return jsonify({'success': False, 'error': 'Order not found'}), 404
    if order['buyer_id'] != g.user['id'] and order['buyer_email'] != g.user['email'] and g.user['role'] != 'admin':
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403
    if order['status'] not in ('Pending', 'Requested'):
        conn.close()
        return jsonify({'success': False, 'error': 'Only pending orders can be cancelled'}), 400
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute("UPDATE enquiries SET status = 'Cancelled', updated_at = ? WHERE id = ?", (now_str, order_id))
    conn.commit()
    conn.close()
    create_notification(order['farmer_id'], "Order Cancelled", f"Buyer cancelled order #{order_id} for {order['crop_name']}.", "status_change", url_for('farmer_dashboard'))
    return jsonify({'success': True, 'message': f"Order #{order_id} cancelled"}), 200


@app.route('/api/mobile/order/<int:order_id>/invoice', methods=['GET'])
def api_mobile_order_invoice(order_id):
    """Return structured invoice payload for an order."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    payment = get_payment_by_order_id(order_id)
    if not payment:
        return jsonify({'success': False, 'error': 'No invoice or payment record found for this order'}), 404
    if g.user['role'] != 'admin' and g.user['id'] not in (payment['buyer_id'], payment['farmer_id']):
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403
    return jsonify({'success': True, 'invoice': dict(payment)}), 200


@app.route('/api/mobile/direct-sale/<int:sale_id>/receipt', methods=['GET'])
def api_mobile_direct_sale_receipt(sale_id):
    """Return structured Direct Farm Sale receipt for mobile."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    sale = get_direct_sale_by_id(sale_id)
    if not sale:
        return jsonify({'success': False, 'error': 'Sale receipt not found'}), 404
    if g.user['role'] != 'admin' and g.user['id'] not in (sale['farmer_id'], sale['buyer_id']):
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403
    return jsonify({'success': True, 'receipt': sale}), 200


@app.route('/api/mobile/chats', methods=['GET'])
def api_mobile_chat_threads():
    """Return user's chat threads and available contacts to start a conversation."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    threads = [dict(t_row) for t_row in get_user_chat_threads(g.user['id'])]
    target_role = 'buyer' if g.user['role'] == 'farmer' else 'farmer'
    conn = get_db()
    contacts = conn.execute(
        "SELECT id, name, role, district, location, phone, COALESCE(is_verified_seller, 0) AS is_verified_seller FROM users WHERE role = ? AND is_active = 1 AND id != ? ORDER BY name ASC LIMIT 40",
        (target_role, g.user['id'])
    ).fetchall()
    conn.close()
    return jsonify({
        'success': True,
        'threads': threads,
        'contacts': [dict(c) for c in contacts]
    }), 200


@app.route('/api/mobile/seller/<int:seller_id>', methods=['GET'])
def api_mobile_seller_profile(seller_id):
    """Public Seller Profile payload with verification, ratings, reviews, and active produce."""
    seller = auth_service.get_user_by_id(seller_id)
    if not seller:
        return jsonify({'success': False, 'error': 'Seller not found'}), 404
    verification = get_seller_verification_by_farmer_id(seller_id)
    is_verified = bool(seller.get('is_verified_seller') or seller.get('verification_status') == 'Verified' or (verification and verification.get('status') == 'Verified'))
    reviews = [dict(r) for r in get_farmer_reviews(seller_id)]
    rating_summary = get_farmer_rating_summary(seller_id)
    base = _mobile_base_url()
    rescue_products = []
    for rp in get_farmer_rescue_products(seller_id):
        d = dict(rp)
        pf = d.get('photo') or resolve_crop_photo(d.get('product_name', ''), d.get('category', ''))
        d['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"
        rescue_products.append(d)

    conn = get_db()
    rows = conn.execute("SELECT * FROM listings WHERE farmer_id = ? AND status = 'Available' ORDER BY created_at DESC", (seller_id,)).fetchall()
    conn.close()
    regular_listings = [_serialize_mobile_listing(r) for r in rows]
    favorited = bool(g.user and g.user['role'] in ('buyer', 'admin') and is_farmer_favorited(g.user['id'], seller_id))

    return jsonify({
        'success': True,
        'seller': {
            'id': seller['id'],
            'name': seller['name'],
            'phone': seller.get('phone'),
            'location': seller.get('location'),
            'district': seller.get('district'),
            'is_verified_seller': is_verified,
            'verification_status': seller.get('verification_status', 'Not Verified')
        },
        'verification': dict(verification) if verification else None,
        'rating_summary': rating_summary,
        'reviews': reviews,
        'rescue_products': rescue_products,
        'listings': regular_listings,
        'is_favorited': favorited
    }), 200


@app.route('/api/mobile/buyer/favorites', methods=['GET'])
def api_mobile_buyer_favorites():
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    favs = [dict(f) for f in get_buyer_favorites(g.user['id'])]
    return jsonify({'success': True, 'favorites': favs}), 200


@app.route('/api/mobile/buyer/offers', methods=['GET'])
def api_mobile_buyer_offers():
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    offers = [dict(o) for o in get_buyer_received_offers(g.user['id'])]
    return jsonify({'success': True, 'offers': offers}), 200


@app.route('/api/mobile/buyer/payments', methods=['GET'])
def api_mobile_buyer_payments():
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    payments = [dict(p) for p in get_buyer_payments(g.user['id'])]
    return jsonify({'success': True, 'payments': payments}), 200


@app.route('/api/mobile/farmer/offers', methods=['GET'])
def api_mobile_farmer_offers():
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403
    offers = [dict(o) for o in get_farmer_offers(g.user['id'])]
    return jsonify({'success': True, 'offers': offers}), 200


@app.route('/api/mobile/farmer/requirements', methods=['GET'])
def api_mobile_farmer_requirements():
    """Return active Buyer Procurement Requirements so farmers can submit offers from mobile."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    conn = get_db()
    rows = conn.execute("""
        SELECT br.*, u.name AS buyer_account_name, u.phone AS buyer_account_phone, u.location AS buyer_location
        FROM buyer_requirements br
        LEFT JOIN users u ON br.buyer_id = u.id
        WHERE br.status = 'Active'
        ORDER BY br.created_at DESC
        LIMIT 60
    """).fetchall()
    conn.close()
    return jsonify({'success': True, 'requirements': [dict(r) for r in rows]}), 200


@app.route('/api/mobile/farmer/listings/<int:listing_id>/toggle-status', methods=['POST'])
def api_mobile_toggle_listing_status(listing_id):
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403
    conn = get_db()
    cursor = conn.cursor()
    row = cursor.execute("SELECT farmer_id, status FROM listings WHERE id = ?", (listing_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'success': False, 'error': 'Listing not found'}), 404
    if g.user['role'] != 'admin' and row['farmer_id'] != g.user['id']:
        conn.close()
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403
    new_status = 'Sold' if row['status'] == 'Available' else 'Available'
    cursor.execute("UPDATE listings SET status = ?, updated_at = ? WHERE id = ?", (new_status, datetime.now().strftime('%Y-%m-%d %H:%M:%S'), listing_id))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'status': new_status, 'message': f"Listing marked as {new_status}"}), 200


@app.route('/api/mobile/farmer/rescue-products', methods=['GET', 'POST'])
def api_mobile_farmer_rescue_products():
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403
    base = _mobile_base_url()
    if request.method == 'GET':
        items = []
        for rp in get_farmer_rescue_products(g.user['id']):
            d = dict(rp)
            pf = d.get('photo') or resolve_crop_photo(d.get('product_name', ''), d.get('category', ''))
            d['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"
            items.append(d)
        return jsonify({'success': True, 'products': items}), 200

    data = request.get_json(silent=True) or {}
    product_name = (data.get('product_name') or '').strip()
    category = (data.get('category') or 'Vegetables').strip()
    quantity = str(data.get('quantity') or '0').strip()
    original_price = str(data.get('original_price') or '0').strip()
    rescue_price = str(data.get('rescue_price') or '0').strip()
    quality_grade = (data.get('quality_grade') or 'Grade A').strip()
    harvest_date = (data.get('harvest_date') or date.today().strftime('%Y-%m-%d')).strip()
    expiry_date = (data.get('expiry_date') or '').strip() or None
    farm_location = (data.get('farm_location') or g.user.get('location') or 'Farmgate').strip()
    district = (data.get('district') or g.user.get('district') or 'Coimbatore').strip()
    pin_code = (data.get('pin_code') or g.user.get('pin_code') or '641001').strip()
    description = (data.get('description') or '').strip()
    whatsapp_number = (data.get('whatsapp_number') or g.user.get('phone') or '').strip()

    photo_filename = None
    if data.get('image_base64'):
        photo_filename = save_base64_image(data.get('image_base64'), prefix='rescue')
    if not photo_filename:
        photo_filename = resolve_crop_photo(product_name, category)

    ok, msg, pid = create_rescue_product(
        farmer_id=g.user['id'], product_name=product_name, category=category,
        quantity=quantity, original_price=original_price, rescue_price=rescue_price,
        harvest_date=harvest_date, farm_location=farm_location, district=district,
        pin_code=pin_code, description=description, quality_grade=quality_grade,
        expiry_date=expiry_date, photo=photo_filename, additional_photos=[],
        whatsapp_number=whatsapp_number
    )
    if not ok:
        return jsonify({'success': False, 'error': msg}), 400
    try:
        ensure_listing_for_rescue_product(pid)
    except Exception:
        pass
    return jsonify({'success': True, 'product_id': pid, 'message': 'Urgent Rescue product published across Rescue Market & Urgent Rescue!'}), 201


@app.route('/api/mobile/farmer/rescue-products/<int:product_id>', methods=['PUT', 'DELETE'])
def api_mobile_farmer_rescue_product_item(product_id):
    if not g.user or g.user['role'] not in ('farmer', 'admin'):
        return jsonify({'success': False, 'error': 'Farmer authentication required'}), 403
    product = get_rescue_product_by_id(product_id)
    if not product or (g.user['role'] != 'admin' and product['farmer_id'] != g.user['id']):
        return jsonify({'success': False, 'error': 'Rescue product not found or unauthorized'}), 404

    if request.method == 'DELETE':
        ok, msg = delete_rescue_product(product_id, product['farmer_id'])
        return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)

    data = request.get_json(silent=True) or {}
    update_data = {
        'product_name': (data.get('product_name') or product['product_name']).strip(),
        'category': (data.get('category') or product['category']).strip(),
        'quantity': str(data.get('quantity') if data.get('quantity') is not None else product['quantity']).strip(),
        'original_price': str(data.get('original_price') if data.get('original_price') is not None else product['original_price']).strip(),
        'rescue_price': str(data.get('rescue_price') if data.get('rescue_price') is not None else product['rescue_price']).strip(),
        'quality_grade': (data.get('quality_grade') or product['quality_grade']).strip(),
        'harvest_date': (data.get('harvest_date') or product['harvest_date']).strip(),
        'expiry_date': (data.get('expiry_date') if data.get('expiry_date') is not None else product['expiry_date']) or None,
        'farm_location': (data.get('farm_location') or product['farm_location']).strip(),
        'district': (data.get('district') or product['district']).strip(),
        'description': (data.get('description') if data.get('description') is not None else product['description'] or '').strip(),
        'status': (data.get('status') or product['status']).strip()
    }
    if data.get('image_base64'):
        saved_photo = save_base64_image(data.get('image_base64'), prefix='rescue')
        if saved_photo:
            update_data['photo'] = saved_photo
    ok, msg = update_rescue_product(product_id, product['farmer_id'], update_data)
    return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)


@app.route('/api/mobile/meeting/<int:meeting_id>', methods=['GET'])
def api_mobile_meeting_detail(meeting_id):
    """Full meeting detail including inspection, negotiation, direct sale, and reschedule history."""
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    meeting = get_meeting_by_id(meeting_id)
    if not meeting:
        return jsonify({'success': False, 'error': 'Meeting not found'}), 404
    if g.user['role'] != 'admin' and g.user['id'] not in (meeting['buyer_id'], meeting['farmer_id']):
        return jsonify({'success': False, 'error': 'Unauthorized'}), 403
    base = _mobile_base_url()
    pf = meeting.get('product_photo') or resolve_crop_photo(meeting.get('product_name', ''), '')
    meeting['photo_url'] = pf if pf.startswith(('http://', 'https://')) else f"{base}/static/uploads/{pf}"
    return jsonify({'success': True, 'meeting': meeting}), 200


@app.route('/api/mobile/meeting/<int:meeting_id>/inspect', methods=['POST'])
def api_mobile_meeting_inspect(meeting_id):
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    meeting = get_meeting_by_id(meeting_id)
    if not meeting or g.user['id'] not in (meeting['buyer_id'], meeting['farmer_id']):
        return jsonify({'success': False, 'error': 'Meeting not found or unauthorized'}), 403
    data = request.get_json(silent=True) or {}
    ok, msg = record_direct_inspection(
        meeting_id=meeting_id,
        inspector_id=g.user['id'],
        freshness=(data.get('product_freshness') or 'Good / Fresh').strip(),
        quality=(data.get('product_quality') or 'Grade A').strip(),
        actual_weight=data.get('actual_weight', meeting['required_quantity']),
        available_qty=data.get('available_quantity', meeting.get('current_stock_qty') or meeting['required_quantity']),
        packaging=(data.get('packaging_condition') or 'Intact crates / boxes').strip(),
        status=(data.get('status') or 'Approved').strip(),
        buyer_notes=(data.get('buyer_notes') or '').strip(),
        farmer_notes=(data.get('farmer_notes') or '').strip()
    )
    return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)


@app.route('/api/mobile/meeting/<int:meeting_id>/negotiate', methods=['POST'])
def api_mobile_meeting_negotiate(meeting_id):
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    meeting = get_meeting_by_id(meeting_id)
    if not meeting or g.user['id'] not in (meeting['buyer_id'], meeting['farmer_id']):
        return jsonify({'success': False, 'error': 'Meeting not found or unauthorized'}), 403
    data = request.get_json(silent=True) or {}
    ok, msg = record_direct_negotiation(
        meeting_id=meeting_id,
        user_id=g.user['id'],
        role=g.user['role'],
        farmer_initial_price=data.get('farmer_initial_price', meeting.get('original_rescue_price') or 25.0),
        buyer_proposed_price=data.get('buyer_proposed_price', meeting.get('original_rescue_price') or 25.0),
        counter_price=data.get('counter_price'),
        counter_by=g.user['role'].capitalize(),
        final_agreed_price=data.get('final_agreed_price'),
        final_quantity=data.get('final_quantity', meeting['required_quantity']),
        notes=(data.get('notes') or '').strip()
    )
    return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)


@app.route('/api/mobile/meeting/<int:meeting_id>/direct-sale', methods=['POST'])
def api_mobile_meeting_direct_sale(meeting_id):
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    meeting = get_meeting_by_id(meeting_id)
    if not meeting or g.user['id'] not in (meeting['buyer_id'], meeting['farmer_id']):
        return jsonify({'success': False, 'error': 'Meeting not found or unauthorized'}), 403
    data = request.get_json(silent=True) or {}
    ok, msg, sale_id = initiate_or_update_direct_sale(
        meeting_id=meeting_id,
        user_id=g.user['id'],
        role=g.user['role'],
        payment_method=(data.get('payment_method') or 'Cash').strip(),
        payment_reference=(data.get('payment_reference') or '').strip(),
        payment_notes=(data.get('payment_notes') or '').strip()
    )
    return jsonify({'success': ok, 'message': msg, 'sale_id': sale_id}), (200 if ok else 400)


@app.route('/api/mobile/notifications/read/<int:notif_id>', methods=['POST'])
def api_mobile_read_notification(notif_id):
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    mark_notification_read(notif_id, g.user['id'])
    return jsonify({'success': True}), 200


@app.route('/api/mobile/notifications/read-all', methods=['POST'])
def api_mobile_read_all_notifications():
    if not g.user:
        return jsonify({'success': False, 'error': 'Authentication required'}), 401
    mark_all_notifications_read(g.user['id'])
    return jsonify({'success': True, 'message': 'All notifications marked as read'}), 200


@app.route('/api/mobile/analytics/export-csv', methods=['GET'])
def api_mobile_export_analytics_csv():
    """Return analytics CSV text for native Share/Export."""
    import csv
    conn = get_db()
    cursor = conn.cursor()
    if g.user and g.user['role'] == 'farmer':
        cursor.execute("""
            SELECT e.id, e.created_at, l.crop_name, e.buyer_name, e.buyer_phone,
                   e.requested_quantity, l.unit, e.offered_price, e.total_price, e.status
            FROM enquiries e JOIN listings l ON e.listing_id = l.id
            WHERE l.farmer_id = ? ORDER BY e.created_at DESC
        """, (g.user['id'],))
    else:
        cursor.execute("""
            SELECT e.id, e.created_at, l.crop_name, e.buyer_name, e.buyer_phone,
                   e.requested_quantity, l.unit, e.offered_price, e.total_price, e.status
            FROM enquiries e JOIN listings l ON e.listing_id = l.id
            ORDER BY e.created_at DESC LIMIT 200
        """)
    rows = cursor.fetchall()
    conn.close()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Order ID', 'Date', 'Crop', 'Buyer', 'Phone', 'Qty', 'Unit', 'Unit Price', 'Total', 'Status'])
    for r in rows:
        writer.writerow([r['id'], r['created_at'], r['crop_name'], r['buyer_name'], r['buyer_phone'], r['requested_quantity'], r['unit'], r['offered_price'], r['total_price'], r['status']])
    return jsonify({'success': True, 'csv': output.getvalue(), 'row_count': len(rows)}), 200


@app.route('/api/mobile/admin/listings/<int:listing_id>', methods=['DELETE', 'PATCH'])
def api_mobile_admin_listing_action(listing_id):
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    conn = get_db()
    cursor = conn.cursor()
    row = cursor.execute("SELECT id, crop_name, status FROM listings WHERE id = ?", (listing_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'success': False, 'error': 'Listing not found'}), 404
    if request.method == 'DELETE':
        cursor.execute("DELETE FROM listings WHERE id = ?", (listing_id,))
        conn.commit()
        conn.close()
        log_activity(f"Listing Deleted #{listing_id} (Mobile Admin)", row['crop_name'])
        return jsonify({'success': True, 'message': f"Listing '{row['crop_name']}' deleted"}), 200
    new_status = 'Sold' if row['status'] == 'Available' else 'Available'
    cursor.execute("UPDATE listings SET status = ?, updated_at = ? WHERE id = ?", (new_status, datetime.now().strftime('%Y-%m-%d %H:%M:%S'), listing_id))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'status': new_status, 'message': f"Listing marked {new_status}"}), 200


@app.route('/api/mobile/admin/users/<int:user_id>', methods=['DELETE'])
def api_mobile_admin_delete_user(user_id):
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    if user_id == g.user['id']:
        return jsonify({'success': False, 'error': 'Cannot delete your own admin account'}), 400
    conn = get_db()
    cursor = conn.cursor()
    target = cursor.execute("SELECT name, email, role FROM users WHERE id = ?", (user_id,)).fetchone()
    if not target or target['role'] == 'admin':
        conn.close()
        return jsonify({'success': False, 'error': 'User not found or cannot delete admin'}), 404
    cursor.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    log_activity("User Deleted (Mobile Admin)", f"{target['name']} ({target['email']})")
    return jsonify({'success': True, 'message': f"User '{target['name']}' deleted"}), 200


@app.route('/api/mobile/admin/users/<int:user_id>/verify', methods=['POST'])
def api_mobile_admin_verify_user(user_id):
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    ok, msg = admin_toggle_user_verification(user_id)
    if ok:
        log_activity("Admin User Verification Toggle (Mobile)", f"User #{user_id}")
    return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)


@app.route('/api/mobile/admin/users/<int:user_id>/send-verification', methods=['POST'])
def api_mobile_admin_send_user_verification(user_id):
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    conn = get_db()
    target = conn.execute("SELECT id, name, email FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not target:
        return jsonify({'success': False, 'error': 'User not found'}), 404
    token = generate_user_email_verification_token(target['id'])
    if not token:
        return jsonify({'success': False, 'error': 'Failed to generate verification token'}), 500
    ok, msg = email_service.send_verification_email(target['email'], target['name'], token, base_url=_mobile_base_url())
    return jsonify({'success': True, 'message': msg or f"Verification email triggered for {target['email']}"}), 200


@app.route('/api/mobile/admin/razorpay-config', methods=['POST'])
def api_mobile_admin_save_razorpay():
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    data = request.get_json(silent=True) or {}
    key_id = (data.get('razorpay_key_id') or '').strip()
    key_secret = (data.get('razorpay_key_secret') or '').strip()
    webhook_secret = (data.get('razorpay_webhook_secret') or '').strip()
    effective_secret = key_secret or (get_razorpay_key_secret() or '')
    if not key_id or not effective_secret:
        return jsonify({'success': False, 'error': 'Razorpay Key ID and Key Secret are required'}), 400
    if not (key_id.startswith('rzp_test_') or key_id.startswith('rzp_live_')):
        return jsonify({'success': False, 'error': 'Key ID must start with rzp_test_ or rzp_live_'}), 400
    from email_service import set_system_setting
    set_system_setting('RAZORPAY_KEY_ID', key_id)
    os.environ['RAZORPAY_KEY_ID'] = key_id
    if key_secret:
        set_system_setting('RAZORPAY_KEY_SECRET', key_secret)
        os.environ['RAZORPAY_KEY_SECRET'] = key_secret
    if webhook_secret:
        set_system_setting('RAZORPAY_WEBHOOK_SECRET', webhook_secret)
        os.environ['RAZORPAY_WEBHOOK_SECRET'] = webhook_secret
    check = test_razorpay_connection(key_id, effective_secret)
    return jsonify({'success': True, 'connected': check['connected'], 'message': check['message'], 'mode': get_razorpay_mode()}), 200


@app.route('/api/mobile/admin/smtp-config', methods=['POST'])
def api_mobile_admin_save_smtp():
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    data = request.get_json(silent=True) or {}
    server = (data.get('smtp_server') or 'smtp.gmail.com').strip()
    try:
        port_num = int(data.get('smtp_port') or 587)
    except (ValueError, TypeError):
        port_num = 587
    username = (data.get('smtp_username') or '').strip()
    password = (data.get('smtp_password') or '').strip()
    use_tls = bool(data.get('smtp_use_tls', True))
    sender_name = (data.get('smtp_sender_name') or 'FarmFresh Rescue Admin').strip()
    http_api_key = (data.get('http_email_api_key') or '').strip()
    email_provider = (data.get('email_provider') or 'auto').strip()
    http_sender_email = (data.get('http_sender_email') or '').strip()
    ok, msg = email_service.save_smtp_config(
        server=server, port=port_num, username=username,
        password=password if password else None, use_tls=use_tls,
        sender_name=sender_name, http_email_api_key=http_api_key if http_api_key else None,
        email_provider=email_provider, http_sender_email=http_sender_email
    )
    return jsonify({'success': ok, 'message': msg or 'SMTP configuration saved'}), (200 if ok else 400)


@app.route('/api/mobile/admin/test-smtp', methods=['POST'])
def api_mobile_admin_test_smtp():
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    data = request.get_json(silent=True) or {}
    recipient = (data.get('recipient_email') or g.user.get('email') or '').strip()
    ok, msg = email_service.test_smtp_connection(recipient, base_url=_mobile_base_url())
    return jsonify({'success': ok, 'message': msg, 'recipient': recipient}), 200


@app.route('/api/mobile/admin/announcements', methods=['POST'])
def api_mobile_admin_create_announcement():
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    data = request.get_json(silent=True) or {}
    title = (data.get('title') or '').strip()
    message = (data.get('message') or '').strip()
    if not title or not message:
        return jsonify({'success': False, 'error': 'Title and message are required'}), 400
    try:
        expires_days = int(data.get('expires_days') or 7)
    except (ValueError, TypeError):
        expires_days = 7
    ok, msg, ann_id = create_broadcast_announcement(
        title=title, message=message,
        category=(data.get('category') or 'General').strip(),
        severity=(data.get('severity') or 'Info').strip(),
        target_role=(data.get('target_role') or 'all').strip().lower(),
        target_district=(data.get('target_district') or 'All Tamil Nadu').strip(),
        action_link=None, action_text=None, expires_days=expires_days,
        created_by=g.user.get('id')
    )
    return jsonify({'success': ok, 'announcement_id': ann_id, 'message': msg}), (201 if ok else 400)


@app.route('/api/mobile/admin/announcements/<int:ann_id>/toggle', methods=['POST'])
def api_mobile_admin_toggle_announcement(ann_id):
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    ok, msg = toggle_broadcast_announcement_status(ann_id)
    return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)


@app.route('/api/mobile/admin/announcements/<int:ann_id>', methods=['DELETE'])
def api_mobile_admin_delete_announcement(ann_id):
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    ok, msg = delete_broadcast_announcement(ann_id)
    return jsonify({'success': ok, 'message': msg}), (200 if ok else 400)


@app.route('/api/mobile/admin/sample-data', methods=['POST'])
def api_mobile_admin_sample_data():
    if not g.user or g.user['role'] != 'admin':
        return jsonify({'success': False, 'error': 'Administrator authentication required'}), 403
    data = request.get_json(silent=True) or {}
    action = (data.get('action') or '').strip().lower()
    from seed_vegetables import remove_sample_data, reset_sample_data
    if action == 'remove':
        count = remove_sample_data()
        log_activity("Sample Data Removed (Mobile Admin)", f"Removed {count} demo listings")
        return jsonify({'success': True, 'message': f"Removed {count} demo listings"}), 200
    elif action == 'reset':
        removed, inserted = reset_sample_data()
        log_activity("Sample Data Reset (Mobile Admin)", f"Removed {removed}, seeded {inserted}")
        return jsonify({'success': True, 'message': f"Reset complete: {inserted} demo listings refreshed"}), 200
    return jsonify({'success': False, 'error': 'Action must be remove or reset'}), 400

# ==========================================
# Error Handlers
# ==========================================

@app.errorhandler(404)
def page_not_found(e):
    return render_template('404.html'), 404

@app.errorhandler(413)
def file_too_large(e):
    flash("Uploaded image is too large! Maximum allowed image size is 3 MB.", "danger")
    return redirect(request.url)

# ==========================================
# Run application
# ==========================================

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_DEBUG', 'False').lower() in ('true', '1')
    print(f"FarmFresh Rescue Platform starting on http://0.0.0.0:{port} ...")
    app.run(host='0.0.0.0', port=port, debug=debug)
