import os
import hmac
import hashlib
import time
import uuid

# Auto-load .env file if available
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# Manual fallback loader for .env from workspace root
_env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
if os.path.exists(_env_path):
    try:
        with open(_env_path, 'r', encoding='utf-8') as _f:
            for _line in _f:
                _line = _line.strip()
                if _line and not _line.startswith('#') and '=' in _line:
                    _k, _v = _line.split('=', 1)
                    _k = _k.strip()
                    _v = _v.strip().strip("'\"")
                    if _k and _k not in os.environ:
                        os.environ[_k] = _v
    except Exception:
        pass

def get_db_setting(key):
    """Retrieve runtime setting value from system_settings table."""
    try:
        import sqlite3
        db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'database.db')
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cur = conn.cursor()
        cur.execute("SELECT value FROM system_settings WHERE key = ?", (key,))
        row = cur.fetchone()
        conn.close()
        if row and row['value'] and str(row['value']).strip():
            return str(row['value']).strip()
    except Exception:
        pass
    return None

# Dynamic credential access (NEVER hardcoded):
# Priority 1: Admin Dashboard DB runtime setting (if explicitly saved by admin)
# Priority 2: Environment variable (.env / Render envVars)
def get_razorpay_key_id():
    db_val = get_db_setting('RAZORPAY_KEY_ID')
    if db_val:
        return db_val
    env_val = os.environ.get('RAZORPAY_KEY_ID')
    if env_val and env_val.strip():
        return env_val.strip()
    return None

def get_razorpay_key_secret():
    db_val = get_db_setting('RAZORPAY_KEY_SECRET')
    if db_val:
        return db_val
    env_val = os.environ.get('RAZORPAY_KEY_SECRET')
    if env_val and env_val.strip():
        return env_val.strip()
    return None

def get_razorpay_webhook_secret():
    db_val = get_db_setting('RAZORPAY_WEBHOOK_SECRET')
    if db_val:
        return db_val
    env_val = os.environ.get('RAZORPAY_WEBHOOK_SECRET')
    if env_val and env_val.strip():
        return env_val.strip()
    return get_razorpay_key_secret()

def get_razorpay_mode():
    """Return 'live' if using rzp_live_ key, else 'test'."""
    key_id = get_razorpay_key_id() or ''
    return 'live' if key_id.startswith('rzp_live_') else 'test'

RAZORPAY_KEY_ID = get_razorpay_key_id()

try:
    import razorpay
    HAS_RAZORPAY_LIB = True
except ImportError:
    HAS_RAZORPAY_LIB = False

def get_razorpay_client():
    """Return configured Razorpay client or None if credentials missing."""
    key_id = get_razorpay_key_id()
    key_secret = get_razorpay_key_secret()
    if HAS_RAZORPAY_LIB and key_id and key_secret:
        try:
            client = razorpay.Client(auth=(key_id, key_secret))
            client.set_app_details({"title": "FarmFresh Rescue", "version": "2.0"})
            return client
        except Exception as e:
            print(f"[Razorpay] Client initialization error: {e}")
            return None
    return None

def test_razorpay_connection(key_id=None, key_secret=None):
    """
    Actively probe Razorpay API to verify whether the configured Key ID & Secret authenticate.
    Returns dict with connected (bool), mode ('test'|'live'), message (str), key_id_masked (str).
    """
    kid = (key_id or get_razorpay_key_id() or '').strip()
    ksec = (key_secret or get_razorpay_key_secret() or '').strip()
    mode = 'live' if kid.startswith('rzp_live_') else 'test'
    masked = (kid[:12] + '...' + kid[-4:]) if len(kid) > 16 else kid

    if not kid or not ksec:
        return {
            'connected': False,
            'mode': mode,
            'key_id_masked': masked,
            'message': 'Razorpay Key ID or Key Secret is missing in environment configuration.'
        }

    if not (kid.startswith('rzp_test_') or kid.startswith('rzp_live_')):
        return {
            'connected': False,
            'mode': mode,
            'key_id_masked': masked,
            'message': 'Invalid Key ID format. Must start with rzp_test_ or rzp_live_.'
        }

    try:
        import requests
        resp = requests.get(
            'https://api.razorpay.com/v1/orders',
            params={'count': 1},
            auth=(kid, ksec),
            timeout=10
        )
        if resp.status_code == 200:
            return {
                'connected': True,
                'mode': mode,
                'key_id_masked': masked,
                'message': f"Connected successfully to Razorpay ({mode.upper()} mode)!"
            }
        elif resp.status_code == 401:
            return {
                'connected': False,
                'mode': mode,
                'key_id_masked': masked,
                'message': 'Authentication failed (HTTP 401): Key ID or Key Secret is invalid or revoked.'
            }
        else:
            err_detail = ''
            try:
                err_detail = resp.json().get('error', {}).get('description', '')
            except Exception:
                pass
            return {
                'connected': False,
                'mode': mode,
                'key_id_masked': masked,
                'message': f"Razorpay API returned HTTP {resp.status_code}: {err_detail or resp.text[:120]}"
            }
    except Exception as e:
        return {
            'connected': False,
            'mode': mode,
            'key_id_masked': masked,
            'message': f"Network error reaching api.razorpay.com: {e}"
        }

def fetch_razorpay_payment(razorpay_payment_id):
    """
    Fetch payment details from Razorpay API to identify actual payment method (UPI/Card/NetBanking/Wallet).
    Returns dict or None on failure.
    """
    if not razorpay_payment_id:
        return None
    client = get_razorpay_client()
    if not client:
        return None
    try:
        return client.payment.fetch(razorpay_payment_id)
    except Exception:
        return None

def format_razorpay_method_label(payment_obj, fallback='Razorpay Online'):
    """Convert Razorpay payment API response method into a readable label."""
    if not isinstance(payment_obj, dict):
        return fallback
    method = str(payment_obj.get('method', '')).lower()
    if method == 'upi':
        vpa = payment_obj.get('vpa')
        return f"Razorpay UPI ({vpa})" if vpa else "Razorpay UPI"
    elif method == 'card':
        card = payment_obj.get('card') or {}
        network = card.get('network') or ''
        last4 = card.get('last4') or ''
        if network and last4:
            return f"Razorpay Card ({network} ••{last4})"
        return "Razorpay Card"
    elif method == 'netbanking':
        bank = payment_obj.get('bank')
        return f"Razorpay NetBanking ({bank})" if bank else "Razorpay NetBanking"
    elif method == 'wallet':
        wallet = payment_obj.get('wallet')
        return f"Razorpay Wallet ({wallet})" if wallet else "Razorpay Wallet"
    elif method:
        return f"Razorpay ({method.title()})"
    return fallback

def create_razorpay_order(amount_in_rupees=None, receipt_id=None, currency="INR", notes=None, amount_paise=None):
    """
    Create a Razorpay order via POST https://api.razorpay.com/v1/orders.
    Amount must be at least 100 paise (₹1.00).
    Returns:
      - 400 on invalid amount (< 100 paise)
      - 401 on missing/invalid Razorpay credentials
      - 500 on Razorpay API or gateway errors
      - 200 {'success': True, 'order_id', 'amount', 'currency', 'key_id'} on success
    """
    if amount_paise is None and amount_in_rupees is not None:
        try:
            amount_paise = int(round(float(amount_in_rupees) * 100))
        except (ValueError, TypeError):
            return {'success': False, 'error': 'Invalid amount', 'status_code': 400}
    elif amount_paise is not None:
        try:
            amount_paise = int(amount_paise)
            amount_in_rupees = amount_paise / 100.0
        except (ValueError, TypeError):
            return {'success': False, 'error': 'Invalid amount_paise', 'status_code': 400}
    else:
        return {'success': False, 'error': 'Amount is required', 'status_code': 400}

    # Minimum amount validation: 100 paise (₹1.00)
    if amount_paise < 100:
        return {'success': False, 'error': 'Minimum order amount is 100 paise (₹1.00)', 'status_code': 400}

    key_id = get_razorpay_key_id()
    key_secret = get_razorpay_key_secret()
    if not key_id or not key_secret:
        return {
            'success': False,
            'error': 'Razorpay credentials not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
            'status_code': 401
        }

    mode = get_razorpay_mode()
    receipt = str(receipt_id or f"rcpt_{int(time.time())}_{uuid.uuid4().hex[:6]}")[:40]
    notes_dict = {str(k): str(v) for k, v in (notes or {}).items()}

    client = get_razorpay_client()
    if client:
        try:
            data = {
                'amount': amount_paise,
                'currency': currency,
                'receipt': receipt,
                'notes': notes_dict,
                'payment_capture': 1
            }
            order = client.order.create(data=data)
            return {
                'success': True,
                'order_id': order['id'],
                'amount': order['amount'],
                'amount_rupees': amount_in_rupees,
                'currency': order.get('currency', currency),
                'key_id': key_id,
                'mode': mode,
                'is_mock': False
            }
        except Exception as e:
            err_msg = str(e)
            print(f"[Razorpay] API error: {err_msg}")
            if 'authentication failed' in err_msg.lower() or 'unauthorized' in err_msg.lower() or '401' in err_msg:
                return {
                    'success': False,
                    'error': f"Razorpay authentication failed: {err_msg}",
                    'status_code': 401
                }
            return {
                'success': False,
                'error': f"Razorpay API error: {err_msg}",
                'status_code': 500
            }

    # Direct HTTP API fallback via requests if SDK unavailable
    try:
        import requests
        resp = requests.post(
            'https://api.razorpay.com/v1/orders',
            auth=(key_id, key_secret),
            json={
                'amount': amount_paise,
                'currency': currency,
                'receipt': receipt,
                'notes': notes_dict,
                'payment_capture': 1
            },
            timeout=10
        )
        if resp.status_code == 200:
            order = resp.json()
            return {
                'success': True,
                'order_id': order['id'],
                'amount': order['amount'],
                'amount_rupees': amount_in_rupees,
                'currency': order.get('currency', currency),
                'key_id': key_id,
                'mode': mode,
                'is_mock': False
            }
        elif resp.status_code == 401:
            return {
                'success': False,
                'error': 'Razorpay authentication failed (HTTP 401)',
                'status_code': 401
            }
        else:
            err_desc = ''
            try:
                err_desc = resp.json().get('error', {}).get('description', '')
            except Exception:
                pass
            return {
                'success': False,
                'error': f"Razorpay API error (HTTP {resp.status_code}): {err_desc or resp.text[:150]}",
                'status_code': 500
            }
    except Exception as e:
        return {
            'success': False,
            'error': f"Razorpay gateway connection error: {e}",
            'status_code': 500
        }

def verify_razorpay_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
    """
    Verify payment signature using HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET).
    Returns (is_valid: bool, reason: str).
    """
    if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
        return False, "Missing required payment fields (razorpay_order_id, razorpay_payment_id, razorpay_signature)"

    key_secret = get_razorpay_key_secret()
    if not key_secret:
        return False, "Razorpay secret key not configured"

    try:
        # Standard Razorpay HMAC-SHA256 signature verification
        msg = f"{razorpay_order_id}|{razorpay_payment_id}".encode('utf-8')
        generated_sig = hmac.new(key_secret.encode('utf-8'), msg, hashlib.sha256).hexdigest()

        if hmac.compare_digest(generated_sig, str(razorpay_signature).strip()):
            return True, "Valid signature"

        return False, "Signature verification failed"
    except Exception as e:
        return False, f"Signature verification error: {e}"

def verify_webhook_signature(payload_body, signature, webhook_secret=None):
    """Verify Razorpay Webhook signature (X-Razorpay-Signature header)."""
    secret = webhook_secret or get_razorpay_webhook_secret()
    if not secret or not signature:
        return False
    try:
        if isinstance(payload_body, str):
            payload_body = payload_body.encode('utf-8')
        expected_sig = hmac.new(secret.encode('utf-8'), payload_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected_sig, str(signature).strip())
    except Exception:
        return False
