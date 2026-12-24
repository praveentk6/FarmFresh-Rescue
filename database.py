import sqlite3
import os
from datetime import datetime, timedelta
import time
import uuid
from werkzeug.security import generate_password_hash

DATABASE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'database.db')

def get_db():
    conn = sqlite3.connect(DATABASE_PATH, timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    conn = get_db()
    conn.execute("PRAGMA journal_mode = WAL")
    cursor = conn.cursor()

    # Users Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('farmer', 'buyer', 'admin')),
        phone TEXT NOT NULL,
        location TEXT,
        pin_code TEXT,
        user_type TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # Produce Listings Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        farmer_id INTEGER NOT NULL,
        crop_name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Vegetables',
        photo TEXT,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL DEFAULT 'kg',
        price_per_unit REAL NOT NULL,
        original_price REAL,
        harvest_date DATE NOT NULL,
        estimated_freshness_date DATE,
        village_town TEXT NOT NULL,
        district TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'Tamil Nadu',
        pin_code TEXT NOT NULL,
        farmer_name TEXT NOT NULL,
        farmer_phone TEXT NOT NULL,
        whatsapp_number TEXT,
        description TEXT,
        urgency_level TEXT NOT NULL DEFAULT 'Normal' CHECK(urgency_level IN ('Normal', 'Needs Attention', 'Urgent Sale')),
        status TEXT NOT NULL DEFAULT 'Available' CHECK(status IN ('Available', 'Sold', 'Inactive')),
        rescued_from_waste INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Buyer Enquiries / Orders Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS enquiries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        buyer_name TEXT NOT NULL,
        buyer_phone TEXT NOT NULL,
        buyer_email TEXT NOT NULL,
        offered_price REAL,
        requested_quantity REAL,
        delivery_preference TEXT DEFAULT 'Direct Pickup / Collection',
        total_price REAL DEFAULT 0,
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Accepted', 'Rejected', 'Declined', 'Ready for Collection', 'Completed', 'Cancelled')),
        cancelled_reason TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Buyer Procurement Requirements (for Smart Buyer Matching)
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS buyer_requirements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        buyer_id INTEGER NOT NULL,
        buyer_name TEXT NOT NULL,
        business_type TEXT NOT NULL,
        crop_name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Vegetables',
        required_quantity REAL NOT NULL,
        unit TEXT NOT NULL DEFAULT 'kg',
        target_price REAL,
        village_town TEXT,
        district TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'Tamil Nadu',
        contact_phone TEXT NOT NULL,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Fulfilled', 'Closed')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Farmer Offers Table (Section 2 & 3: Farmer Product Offer Workflow)
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS farmer_offers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        offer_code TEXT UNIQUE NOT NULL,
        requirement_id INTEGER,
        farmer_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        listing_id INTEGER,
        crop_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL DEFAULT 'kg',
        price_per_kg REAL NOT NULL,
        harvest_date DATE NOT NULL,
        quality_description TEXT,
        photo TEXT,
        delivery_preference TEXT DEFAULT 'Farmer Pickup',
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'Pending Buyer Review' 
            CHECK(status IN ('Pending Buyer Review', 'Accepted', 'Rejected', 'Counter Offered', 'Cancelled')),
        counter_price REAL,
        counter_quantity REAL,
        counter_notes TEXT,
        rejection_reason TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (requirement_id) REFERENCES buyer_requirements(id) ON DELETE SET NULL,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE SET NULL
    )
    ''')

    # Notifications Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'info' CHECK(type IN ('info', 'order', 'urgent_risk', 'status_change', 'alert')),
        link TEXT,
        is_read INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Activity Log Table for Admin monitoring
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        details TEXT NOT NULL,
        user_email TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # Favorite Farmers (for Buyer Dashboard)
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS favorite_farmers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        buyer_id INTEGER NOT NULL,
        farmer_id INTEGER NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(buyer_id, farmer_id),
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # AI Quality Inspections Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS quality_inspections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id INTEGER,
        farmer_id INTEGER NOT NULL,
        crop_name TEXT NOT NULL,
        image_filename TEXT NOT NULL,
        quality_grade TEXT NOT NULL,
        confidence REAL NOT NULL,
        color_score REAL,
        defect_score REAL,
        freshness_assessment TEXT,
        target_buyers TEXT,
        source TEXT DEFAULT 'AI Visual Inspection',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # AI Chat Logs Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS ai_chat_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        session_id TEXT,
        user_message TEXT NOT NULL,
        bot_response TEXT NOT NULL,
        lang TEXT DEFAULT 'en',
        intent TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # Payments & Transactions Table (Razorpay & COD)
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        listing_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        farmer_id INTEGER NOT NULL,
        transaction_id TEXT UNIQUE NOT NULL,
        razorpay_order_id TEXT,
        razorpay_payment_id TEXT,
        razorpay_signature TEXT,
        payment_method TEXT NOT NULL DEFAULT 'Online',
        amount REAL NOT NULL,
        currency TEXT DEFAULT 'INR',
        subtotal REAL NOT NULL,
        delivery_charges REAL DEFAULT 0,
        payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK(payment_status IN ('Pending', 'Paid', 'Failed', 'Cancelled', 'Refunded', 'COD Pending')),
        payout_status TEXT NOT NULL DEFAULT 'Unsettled' CHECK(payout_status IN ('Unsettled', 'Processing', 'Settled')),
        payout_date TIMESTAMP,
        refund_status TEXT DEFAULT 'None' CHECK(refund_status IN ('None', 'Requested', 'Approved', 'Rejected', 'Processed')),
        refund_reason TEXT,
        refund_amount REAL DEFAULT 0,
        refund_tx_id TEXT,
        idempotency_key TEXT UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES enquiries(id) ON DELETE CASCADE,
        FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Live Market Prices Benchmark Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS market_prices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        crop_name TEXT NOT NULL,
        category TEXT DEFAULT 'Vegetables',
        market_name TEXT NOT NULL,
        district TEXT NOT NULL,
        modal_price REAL NOT NULL,
        min_price REAL NOT NULL,
        max_price REAL NOT NULL,
        price_date DATE NOT NULL,
        trend TEXT DEFAULT 'stable' CHECK(trend IN ('up', 'down', 'stable')),
        unit TEXT DEFAULT 'kg',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # Farmer-Buyer Live Chat Messages
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS chat_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_id INTEGER NOT NULL,
        receiver_id INTEGER NOT NULL,
        order_id INTEGER,
        listing_id INTEGER,
        message TEXT NOT NULL,
        image_filename TEXT,
        offer_price REAL,
        offer_quantity REAL,
        offer_status TEXT DEFAULT 'None' CHECK(offer_status IN ('None', 'Pending', 'Accepted', 'Declined')),
        is_read INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Weather Alerts Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS weather_alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        district TEXT NOT NULL,
        severity TEXT NOT NULL CHECK(severity IN ('Info', 'Advisory', 'Warning', 'Critical')),
        condition TEXT NOT NULL,
        temperature REAL,
        rainfall_prob INTEGER,
        title TEXT NOT NULL,
        advice TEXT NOT NULL,
        affected_crops TEXT,
        valid_until DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    ''')

    # Safe Schema Migrations for existing database
    # 1. users migrations
    cursor.execute("PRAGMA table_info(users)")
    user_cols = [r[1] for r in cursor.fetchall()]
    if 'is_active' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN is_active INTEGER DEFAULT 1")
    if 'latitude' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN latitude REAL")
    if 'longitude' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN longitude REAL")
    if 'district' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN district TEXT")
    if 'email_verified' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 0")
    if 'verification_token' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN verification_token TEXT")
    if 'verified_at' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN verified_at TIMESTAMP")
    if 'verification_status' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN verification_status TEXT DEFAULT 'Not Verified'")
    if 'is_verified_seller' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN is_verified_seller INTEGER DEFAULT 0")
    if 'seller_rating' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN seller_rating REAL DEFAULT 0.0")
    if 'total_reviews' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN total_reviews INTEGER DEFAULT 0")

    # 2. listings migrations
    cursor.execute("PRAGMA table_info(listings)")
    listing_cols = [r[1] for r in cursor.fetchall()]
    if 'state' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN state TEXT NOT NULL DEFAULT 'Tamil Nadu'")
    if 'estimated_freshness_date' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN estimated_freshness_date DATE")
    if 'urgency_level' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN urgency_level TEXT NOT NULL DEFAULT 'Normal'")
    if 'rescued_from_waste' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN rescued_from_waste INTEGER DEFAULT 0")
    if 'storage_condition' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN storage_condition TEXT DEFAULT 'Ambient / Room Temperature'")
    if 'freshness_score' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN freshness_score REAL DEFAULT 85")
    if 'freshness_grade' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN freshness_grade TEXT DEFAULT 'Fresh'")
    if 'quality_grade' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN quality_grade TEXT DEFAULT 'Grade A'")
    if 'quality_confidence' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN quality_confidence REAL DEFAULT 90")
    if 'quality_analysis' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN quality_analysis TEXT")
    if 'suggested_price' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN suggested_price REAL")
    if 'latitude' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN latitude REAL")
    if 'longitude' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN longitude REAL")
    if 'reserved_quantity' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN reserved_quantity REAL DEFAULT 0")
    if 'shelf_life_days' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN shelf_life_days INTEGER DEFAULT 7")
    if 'qr_code_token' not in listing_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN qr_code_token TEXT")

    # 3. enquiries migrations (ensure new columns & status compatibility)
    cursor.execute("PRAGMA table_info(enquiries)")
    enquiry_cols = [r[1] for r in cursor.fetchall()]
    if 'delivery_preference' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_preference TEXT DEFAULT 'Direct Pickup / Collection'")
    if 'total_price' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN total_price REAL DEFAULT 0")
    if 'payment_method' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN payment_method TEXT DEFAULT 'COD'")
    if 'payment_status' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN payment_status TEXT DEFAULT 'Unpaid'")
    if 'delivery_charges' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_charges REAL DEFAULT 0")
    if 'updated_at' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN updated_at TIMESTAMP DEFAULT NULL")
    if 'cancelled_reason' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN cancelled_reason TEXT")
    if 'tracking_notes' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN tracking_notes TEXT")
    if 'delivery_address' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_address TEXT")
    if 'delivery_lat' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_lat REAL")
    if 'delivery_lng' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_lng REAL")
    if 'status_timeline' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN status_timeline TEXT")
    if 'order_code' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN order_code TEXT")
    if 'offer_id' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN offer_id INTEGER")
    if 'harvest_status' not in enq_cols if 'enq_cols' in locals() else 'order_code' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN harvest_status TEXT DEFAULT 'Harvest Pending'")
    if 'harvested_quantity' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN harvested_quantity REAL")
    if 'harvest_notes' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN harvest_notes TEXT")
    if 'fresh_product_image' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN fresh_product_image TEXT")
    if 'delivery_mode' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_mode TEXT DEFAULT 'Farmer Pickup'")
    if 'pickup_datetime' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN pickup_datetime TEXT")
    if 'delivery_partner' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_partner TEXT")
    if 'delivery_status' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivery_status TEXT DEFAULT 'Pending'")
    if 'handover_otp' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN handover_otp TEXT")
    if 'handover_qr_token' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN handover_qr_token TEXT")
    if 'handover_verified' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN handover_verified INTEGER DEFAULT 0")
    if 'handover_at' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN handover_at TIMESTAMP")
    if 'delivered_quantity' not in enquiry_cols:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN delivered_quantity REAL")

    # 4. buyer_requirements migrations
    cursor.execute("PRAGMA table_info(buyer_requirements)")
    req_cols = [r[1] for r in cursor.fetchall()]
    if 'required_date' not in req_cols:
        cursor.execute("ALTER TABLE buyer_requirements ADD COLUMN required_date DATE")
    if 'is_verified' not in req_cols:
        cursor.execute("ALTER TABLE buyer_requirements ADD COLUMN is_verified INTEGER DEFAULT 1")
    if 'payment_terms' not in req_cols:
        cursor.execute("ALTER TABLE buyer_requirements ADD COLUMN payment_terms TEXT DEFAULT 'Payment on Delivery / Online'")

    cursor.execute("UPDATE buyer_requirements SET required_date = DATE('now', '+4 days') WHERE required_date IS NULL")
    cursor.execute("UPDATE buyer_requirements SET is_verified = 1 WHERE is_verified IS NULL")
    cursor.execute("UPDATE buyer_requirements SET payment_terms = 'Payment on Delivery / Online' WHERE payment_terms IS NULL")

    # Migrate enquiries CHECK constraint to include full lifecycle and Confirmed status
    try:
        cursor.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='enquiries'")
        enq_sql_row = cursor.fetchone()
        if enq_sql_row and "'Confirmed'" not in enq_sql_row[0]:
            cursor.execute("PRAGMA foreign_keys = OFF")
            cursor.execute('''
            CREATE TABLE enquiries_migrated (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                listing_id INTEGER NOT NULL,
                buyer_id INTEGER NOT NULL,
                buyer_name TEXT NOT NULL,
                buyer_phone TEXT NOT NULL,
                buyer_email TEXT NOT NULL,
                offered_price REAL,
                requested_quantity REAL,
                delivery_preference TEXT DEFAULT 'Direct Pickup / Collection',
                total_price REAL DEFAULT 0,
                message TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Confirmed', 'Accepted', 'Packed', 'Shipped', 'Ready for Pickup', 'In Transit', 'Out for Delivery', 'Delivered', 'Completed', 'Ready for Collection', 'Rejected', 'Declined', 'Cancelled', 'Processing', 'Order Placed', 'Order Accepted', 'Order Rejected')),
                cancelled_reason TEXT,
                tracking_notes TEXT,
                delivery_address TEXT,
                delivery_lat REAL,
                delivery_lng REAL,
                status_timeline TEXT,
                order_code TEXT,
                offer_id INTEGER,
                harvest_status TEXT DEFAULT 'Harvest Pending',
                harvested_quantity REAL,
                harvest_notes TEXT,
                fresh_product_image TEXT,
                delivery_mode TEXT DEFAULT 'Farmer Pickup',
                pickup_datetime TEXT,
                delivery_partner TEXT,
                delivery_status TEXT DEFAULT 'Pending',
                handover_otp TEXT,
                handover_qr_token TEXT,
                handover_verified INTEGER DEFAULT 0,
                handover_at TIMESTAMP,
                delivered_quantity REAL,
                payment_method TEXT DEFAULT 'COD',
                payment_status TEXT DEFAULT 'Unpaid',
                delivery_charges REAL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
                FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
            )
            ''')
            cursor.execute('''
            INSERT INTO enquiries_migrated (
                id, listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
                offered_price, requested_quantity, delivery_preference, total_price,
                message, status, cancelled_reason, tracking_notes, delivery_address,
                delivery_lat, delivery_lng, status_timeline, order_code, offer_id,
                harvest_status, harvested_quantity, harvest_notes, fresh_product_image,
                delivery_mode, pickup_datetime, delivery_partner, delivery_status,
                handover_otp, handover_qr_token, handover_verified, handover_at,
                delivered_quantity, payment_method, payment_status, delivery_charges,
                created_at, updated_at
            )
            SELECT 
                id, listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
                offered_price, requested_quantity, 
                COALESCE(delivery_preference, 'Direct Pickup / Collection'),
                COALESCE(total_price, 0),
                message, status, cancelled_reason, tracking_notes, delivery_address,
                delivery_lat, delivery_lng, status_timeline,
                COALESCE(order_code, 'ORD-2026-' || SUBSTR('0000' || id, -4)),
                offer_id,
                COALESCE(harvest_status, 'Harvest Pending'),
                harvested_quantity, harvest_notes, fresh_product_image,
                COALESCE(delivery_mode, 'Farmer Pickup'),
                pickup_datetime, delivery_partner,
                COALESCE(delivery_status, 'Pending'),
                COALESCE(handover_otp, PRINTF('%06d', ABS(RANDOM()) % 900000 + 100000)),
                COALESCE(handover_qr_token, HEX(RANDOMBLOB(16))),
                COALESCE(handover_verified, 0),
                handover_at, delivered_quantity,
                COALESCE(payment_method, 'COD'),
                COALESCE(payment_status, 'Unpaid'),
                COALESCE(delivery_charges, 0),
                created_at, 
                COALESCE(updated_at, created_at)
            FROM enquiries
            ''')
            cursor.execute("DROP TABLE enquiries")
            cursor.execute("ALTER TABLE enquiries_migrated RENAME TO enquiries")
            cursor.execute("PRAGMA foreign_keys = ON")
    except Exception as e:
        print(f"Enquiries migration note: {e}")

    try:
        cursor.execute("UPDATE enquiries SET order_code = 'ORD-2026-' || SUBSTR('0000' || id, -4) WHERE order_code IS NULL")
        cursor.execute("UPDATE enquiries SET handover_otp = PRINTF('%06d', ABS(RANDOM()) % 900000 + 100000) WHERE handover_otp IS NULL")
        cursor.execute("UPDATE enquiries SET handover_qr_token = HEX(RANDOMBLOB(16)) WHERE handover_qr_token IS NULL")
    except Exception as _e:
        pass

    # ============================================================================
    # DIRECT MEET & SELL AND SHARED RESCUE PRODUCTS MARKETPLACE TABLES
    # ============================================================================

    # 1. Shared Rescue Products Marketplace Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS rescue_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        farmer_id INTEGER NOT NULL,
        listing_id INTEGER,
        product_name TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ('Vegetables', 'Fruits', 'Grains', 'Leafy Vegetables', 'Other Agricultural Products')),
        photo TEXT,
        additional_photos TEXT,
        quantity REAL NOT NULL,
        initial_quantity REAL NOT NULL,
        unit TEXT NOT NULL DEFAULT 'kg',
        original_price REAL NOT NULL,
        rescue_price REAL NOT NULL,
        discount_percent REAL DEFAULT 0,
        quality_grade TEXT NOT NULL DEFAULT 'Grade A',
        harvest_date DATE NOT NULL,
        expiry_date DATE,
        farm_location TEXT NOT NULL,
        district TEXT NOT NULL,
        pin_code TEXT,
        farmer_name TEXT NOT NULL,
        farmer_phone TEXT NOT NULL,
        whatsapp_number TEXT,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'Available' CHECK(status IN ('Available', 'Partially Reserved', 'Sold', 'Expired', 'Removed')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE SET NULL
    )
    ''')

    # 2. Direct Face-to-Face Meetings Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS direct_meetings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_code TEXT UNIQUE NOT NULL,
        listing_id INTEGER,
        rescue_product_id INTEGER,
        farmer_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        buyer_name TEXT NOT NULL,
        buyer_phone TEXT NOT NULL,
        farmer_name TEXT NOT NULL,
        farmer_phone TEXT NOT NULL,
        product_name TEXT NOT NULL,
        required_quantity REAL NOT NULL,
        proposed_date DATE NOT NULL,
        proposed_time TEXT NOT NULL,
        meeting_location TEXT NOT NULL,
        buyer_notes TEXT,
        farmer_notes TEXT,
        status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Confirmed', 'Rescheduled', 'Completed', 'Cancelled', 'Rejected')),
        rescheduled_date DATE,
        rescheduled_time TEXT,
        rescheduled_location TEXT,
        rescheduled_by TEXT,
        cancellation_reason TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (rescue_product_id) REFERENCES rescue_products(id) ON DELETE SET NULL
    )
    ''')

    # 3. Direct Product Inspections Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS direct_inspections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_id INTEGER NOT NULL,
        inspector_id INTEGER NOT NULL,
        product_freshness TEXT,
        product_quality TEXT,
        actual_weight REAL,
        available_quantity REAL,
        packaging_condition TEXT,
        status TEXT NOT NULL DEFAULT 'Inspection Pending' CHECK(status IN ('Inspection Pending', 'Inspection in Progress', 'Approved', 'Not Approved')),
        buyer_notes TEXT,
        farmer_notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (meeting_id) REFERENCES direct_meetings(id) ON DELETE CASCADE
    )
    ''')

    # 4. Direct Price Negotiations Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS direct_negotiations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_id INTEGER NOT NULL,
        farmer_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        farmer_initial_price REAL NOT NULL,
        buyer_proposed_price REAL NOT NULL,
        counter_price REAL,
        counter_by TEXT,
        final_agreed_price REAL,
        final_quantity REAL,
        total_amount REAL,
        buyer_agreed INTEGER DEFAULT 0,
        farmer_agreed INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'Negotiating' CHECK(status IN ('Negotiating', 'Agreed', 'Declined')),
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (meeting_id) REFERENCES direct_meetings(id) ON DELETE CASCADE
    )
    ''')

    # 5. Direct Sales, Payments & Receipts Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS direct_sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sale_code TEXT UNIQUE NOT NULL,
        meeting_id INTEGER,
        rescue_product_id INTEGER,
        listing_id INTEGER,
        farmer_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        final_quantity REAL NOT NULL,
        agreed_price_per_kg REAL NOT NULL,
        total_amount REAL NOT NULL,
        meeting_date DATE NOT NULL,
        sale_location TEXT NOT NULL,
        payment_method TEXT NOT NULL CHECK(payment_method IN ('Cash', 'UPI', 'Bank Transfer')),
        payment_reference TEXT,
        payment_notes TEXT,
        payment_verified INTEGER DEFAULT 0,
        buyer_confirmed INTEGER DEFAULT 0,
        buyer_confirmed_at TIMESTAMP,
        farmer_confirmed INTEGER DEFAULT 0,
        farmer_confirmed_at TIMESTAMP,
        status TEXT NOT NULL DEFAULT 'Pending Confirmation' CHECK(status IN ('Pending Confirmation', 'Confirmed', 'Completed', 'Cancelled')),
        receipt_number TEXT UNIQUE,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (meeting_id) REFERENCES direct_meetings(id) ON DELETE SET NULL,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Meeting Reschedule Requests Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS meeting_reschedule_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_id INTEGER NOT NULL,
        requested_by TEXT NOT NULL,
        requester_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        farmer_id INTEGER NOT NULL,
        original_date DATE NOT NULL,
        original_time TEXT NOT NULL,
        proposed_date DATE NOT NULL,
        proposed_time TEXT NOT NULL,
        proposed_location TEXT,
        reason TEXT,
        status TEXT DEFAULT 'Pending' CHECK(status IN ('Pending', 'Accepted', 'Rejected', 'Cancelled')),
        response_notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        responded_at TIMESTAMP,
        FOREIGN KEY (meeting_id) REFERENCES direct_meetings(id) ON DELETE CASCADE,
        FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Seller Verifications Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS seller_verifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        farmer_id INTEGER NOT NULL,
        seller_name TEXT NOT NULL,
        mobile_number TEXT NOT NULL,
        farm_name TEXT,
        farm_address TEXT NOT NULL,
        farm_location TEXT,
        district TEXT,
        document_type TEXT NOT NULL,
        document_number TEXT,
        document_file TEXT NOT NULL,
        additional_document_file TEXT,
        status TEXT DEFAULT 'Verification Pending' CHECK(status IN ('Not Verified', 'Verification Pending', 'Verified', 'Rejected')),
        admin_notes TEXT,
        rejection_reason TEXT,
        submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TIMESTAMP,
        reviewed_by INTEGER,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
    )
    ''')

    # Buyer Reviews and Rating System Table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS buyer_reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        buyer_id INTEGER NOT NULL,
        farmer_id INTEGER NOT NULL,
        transaction_id INTEGER,
        meeting_id INTEGER,
        product_id INTEGER,
        buyer_name TEXT NOT NULL,
        farmer_name TEXT,
        product_name TEXT,
        rating REAL NOT NULL CHECK(rating >= 1 AND rating <= 5),
        quality_rating REAL DEFAULT 5,
        freshness_rating REAL DEFAULT 5,
        communication_rating REAL DEFAULT 5,
        price_rating REAL DEFAULT 5,
        overall_rating REAL DEFAULT 5,
        comment TEXT,
        is_verified_purchase INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP,
        FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (transaction_id) REFERENCES direct_sales(id) ON DELETE SET NULL,
        FOREIGN KEY (meeting_id) REFERENCES direct_meetings(id) ON DELETE SET NULL
    )
    ''')

    # Migrations for buyer_reviews and seller_verifications
    cursor.execute("PRAGMA table_info(buyer_reviews)")
    br_cols = [r[1] for r in cursor.fetchall()]
    if 'updated_at' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN updated_at TIMESTAMP")
        except Exception:
            pass
    if 'review_photo' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN review_photo TEXT")
        except Exception:
            pass
    if 'product_photo' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN product_photo TEXT")
        except Exception:
            pass
    if 'order_id' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN order_id INTEGER")
        except Exception:
            pass
    if 'review_title' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN review_title TEXT")
        except Exception:
            pass
    if 'delivery_rating' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN delivery_rating REAL DEFAULT 5")
        except Exception:
            pass
    if 'seller_response' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN seller_response TEXT")
        except Exception:
            pass
    if 'seller_responded_at' not in br_cols:
        try:
            cursor.execute("ALTER TABLE buyer_reviews ADD COLUMN seller_responded_at TIMESTAMP")
        except Exception:
            pass

    cursor.execute("PRAGMA table_info(seller_verifications)")
    sv_cols = [r[1] for r in cursor.fetchall()]
    for col_name, col_def in [
        ('email', 'TEXT'),
        ('unique_auth_code', 'TEXT'),
        ('verification_hash', 'TEXT'),
        ('otp_verified', 'INTEGER DEFAULT 0'),
        ('otp_verified_at', 'TIMESTAMP'),
        ('aadhaar_last4', 'TEXT'),
        ('pan_or_gst', 'TEXT'),
        ('upi_or_bank_holder', 'TEXT'),
        ('farm_lat', 'REAL'),
        ('farm_lng', 'REAL'),
        ('farm_pincode', 'TEXT'),
        ('selfie_proof_file', 'TEXT'),
        ('trust_score', 'INTEGER DEFAULT 0'),
    ]:
        if col_name not in sv_cols:
            try:
                cursor.execute(f"ALTER TABLE seller_verifications ADD COLUMN {col_name} {col_def}")
            except Exception:
                pass

    cursor.execute("PRAGMA table_info(users)")
    u_cols = [r[1] for r in cursor.fetchall()]
    if 'seller_auth_id' not in u_cols:
        try:
            cursor.execute("ALTER TABLE users ADD COLUMN seller_auth_id TEXT")
        except Exception:
            pass

    cursor.execute('''
    CREATE TABLE IF NOT EXISTS seller_verification_otps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        farmer_id INTEGER NOT NULL,
        target_email TEXT,
        target_phone TEXT,
        otp_code TEXT NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        verified INTEGER DEFAULT 0,
        verified_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
    )
    ''')

    # Migrations for chat_messages & listings
    cursor.execute("PRAGMA table_info(chat_messages)")
    cm_cols = [r[1] for r in cursor.fetchall()]
    if 'meeting_id' not in cm_cols:
        cursor.execute("ALTER TABLE chat_messages ADD COLUMN meeting_id INTEGER")

    cursor.execute("PRAGMA table_info(listings)")
    l_cols = [r[1] for r in cursor.fetchall()]
    if 'additional_photos' not in l_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN additional_photos TEXT")
    if 'expiry_date' not in l_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN expiry_date DATE")
    if 'rescue_price' not in l_cols:
        cursor.execute("ALTER TABLE listings ADD COLUMN rescue_price REAL")
    conn.commit()

    # Seed rescue_products from existing listings if empty
    try:
        cursor.execute("SELECT COUNT(*) FROM rescue_products")
        if cursor.fetchone()[0] == 0:
            cursor.execute("""
                INSERT INTO rescue_products (
                    farmer_id, listing_id, product_name, category, photo, quantity, initial_quantity,
                    unit, original_price, rescue_price, discount_percent, quality_grade, harvest_date,
                    expiry_date, farm_location, district, pin_code, farmer_name, farmer_phone, whatsapp_number,
                    description, status, created_at, updated_at
                )
                SELECT farmer_id, id, crop_name, 
                       CASE WHEN category IN ('Vegetables', 'Fruits', 'Grains', 'Leafy Vegetables', 'Other Agricultural Products') THEN category ELSE 'Vegetables' END,
                       photo, quantity, quantity, unit, 
                       CASE WHEN original_price IS NOT NULL AND original_price > price_per_unit THEN original_price ELSE ROUND(price_per_unit * 1.3, 2) END,
                       price_per_unit,
                       ROUND(MAX(0, ((CASE WHEN original_price IS NOT NULL AND original_price > price_per_unit THEN original_price ELSE ROUND(price_per_unit * 1.3, 2) END) - price_per_unit) / (CASE WHEN original_price IS NOT NULL AND original_price > price_per_unit THEN original_price ELSE ROUND(price_per_unit * 1.3, 2) END) * 100), 1),
                       COALESCE(quality_grade, 'Grade A'), harvest_date, estimated_freshness_date,
                       village_town, district, pin_code, farmer_name, farmer_phone, whatsapp_number,
                       description, 
                       CASE WHEN status = 'Available' THEN 'Available' ELSE 'Sold' END,
                       created_at, updated_at
                FROM listings
            """)
    except Exception as _seed_err:
        print(f"Rescue products seed notice: {_seed_err}")

    try:
        seed_market_prices(conn)
        seed_weather_alerts(conn)
        seed_sample_buyer_reviews(conn)
        seed_expanded_rescue_products(conn)
        sync_urgent_rescue_real_images(conn)
    except Exception as _e:
        pass

    conn.commit()
    conn.close()

def create_notification(user_id, title, message, notif_type='info', link=None):
    """Helper to store an in-app notification for a user."""
    allowed_types = ('info', 'order', 'urgent_risk', 'status_change', 'alert')
    safe_type = notif_type if notif_type in allowed_types else 'info'
    conn = None
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO notifications (user_id, title, message, type, link)
            VALUES (?, ?, ?, ?, ?)
        ''', (user_id, title, message, safe_type, link))
        conn.commit()
        return True
    except Exception as e:
        print(f"Error creating notification: {e}")
        return False
    finally:
        if conn is not None:
            try:
                conn.close()
            except Exception:
                pass

def get_unread_notifications_count(user_id):
    """Return count of unread notifications for user."""
    if not user_id:
        return 0
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0", (user_id,))
        count = cursor.fetchone()[0]
        conn.close()
        return count
    except Exception:
        return 0

def get_user_notifications(user_id, limit=20):
    """Fetch notifications for user ordered by newest first."""
    if not user_id:
        return []
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT * FROM notifications 
            WHERE user_id = ? 
            ORDER BY created_at DESC 
            LIMIT ?
        ''', (user_id, limit))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

def mark_notification_read(notification_id, user_id=None):
    """Mark a single notification as read."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        if user_id:
            cursor.execute("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", (notification_id, user_id))
        else:
            cursor.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notification_id,))
        conn.commit()
        conn.close()
        return True
    except Exception:
        return False

def mark_all_notifications_read(user_id):
    """Mark all notifications as read for a user."""
    if not user_id:
        return False
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user_id,))
        conn.commit()
        conn.close()
        return True
    except Exception:
        return False

# ==========================================
# AI 2.0 Helpers: Favorites, Quality & Orders
# ==========================================

def toggle_favorite_farmer(buyer_id, farmer_id):
    """Toggle a farmer in a buyer's favorite list."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM favorite_farmers WHERE buyer_id = ? AND farmer_id = ?", (buyer_id, farmer_id))
        row = cursor.fetchone()
        if row:
            cursor.execute("DELETE FROM favorite_farmers WHERE id = ?", (row['id'],))
            favorited = False
        else:
            cursor.execute("INSERT INTO favorite_farmers (buyer_id, farmer_id) VALUES (?, ?)", (buyer_id, farmer_id))
            favorited = True
        conn.commit()
        conn.close()
        return {'success': True, 'favorited': favorited}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def is_farmer_favorited(buyer_id, farmer_id, conn=None):
    """Check if farmer is favorited by buyer."""
    if not buyer_id or not farmer_id:
        return False
    close_conn = False
    try:
        if conn is None:
            conn = get_db()
            close_conn = True
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM favorite_farmers WHERE buyer_id = ? AND farmer_id = ?", (buyer_id, farmer_id))
        fav = cursor.fetchone() is not None
        if close_conn:
            conn.close()
        return fav
    except Exception:
        return False

def get_buyer_favorites(buyer_id):
    """Fetch all favorite farmers for a buyer with their active listings count."""
    if not buyer_id:
        return []
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT u.id, u.name, u.email, u.phone, u.location, u.pin_code,
                   COUNT(DISTINCT l.id) AS active_listings_count,
                   ff.created_at AS favorited_at
            FROM favorite_farmers ff
            JOIN users u ON ff.farmer_id = u.id
            LEFT JOIN listings l ON l.farmer_id = u.id AND l.status = 'Available'
            WHERE ff.buyer_id = ?
            GROUP BY u.id
            ORDER BY ff.created_at DESC
        ''', (buyer_id,))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception as e:
        print(f"Error fetching favorites: {e}")
        return []

def save_quality_inspection(farmer_id, crop_name, image_filename, quality_grade,
                            confidence, color_score=None, defect_score=None,
                            freshness_assessment=None, target_buyers=None,
                            listing_id=None, source='AI Visual Inspection'):
    """Record a produce quality grading inspection."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO quality_inspections (
                listing_id, farmer_id, crop_name, image_filename,
                quality_grade, confidence, color_score, defect_score,
                freshness_assessment, target_buyers, source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            listing_id, farmer_id, crop_name, image_filename,
            quality_grade, confidence, color_score, defect_score,
            freshness_assessment, target_buyers, source
        ))
        inspection_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return inspection_id
    except Exception as e:
        print(f"Error saving quality inspection: {e}")
        return None

def get_farmer_quality_inspections(farmer_id, limit=15):
    """Retrieve quality inspection history for farmer."""
    if not farmer_id:
        return []
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT * FROM quality_inspections
            WHERE farmer_id = ?
            ORDER BY created_at DESC
            LIMIT ?
        ''', (farmer_id, limit))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

def log_ai_chat(user_id, session_id, user_message, bot_response, lang='en', intent=None):
    """Persist conversation snippet for contextual assistance."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO ai_chat_logs (user_id, session_id, user_message, bot_response, lang, intent)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', (user_id, session_id, user_message, bot_response, lang, intent))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error logging AI chat: {e}")
        return False

def update_order_lifecycle(order_id, new_status, note=None, delivery_address=None,
                           delivery_lat=None, delivery_lng=None):
    """
    Update order status and append an entry to the status_timeline JSON.
    Supports: Pending -> Accepted -> Packed -> Shipped -> Delivered / Cancelled
    """
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT status, status_timeline FROM enquiries WHERE id = ?", (order_id,))
        order = cursor.fetchone()
        if not order:
            conn.close()
            return False, "Order not found"

        current_timeline = []
        if order['status_timeline']:
            try:
                current_timeline = json.loads(order['status_timeline'])
            except Exception:
                current_timeline = []

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        timeline_entry = {
            'status': new_status,
            'timestamp': now_str,
            'note': note or f"Status changed from {order['status']} to {new_status}"
        }
        if delivery_lat and delivery_lng:
            timeline_entry['lat'] = delivery_lat
            timeline_entry['lng'] = delivery_lng

        current_timeline.append(timeline_entry)
        timeline_json = json.dumps(current_timeline)

        cursor.execute('''
            UPDATE enquiries
            SET status = ?,
                tracking_notes = COALESCE(?, tracking_notes),
                delivery_address = COALESCE(?, delivery_address),
                delivery_lat = COALESCE(?, delivery_lat),
                delivery_lng = COALESCE(?, delivery_lng),
                status_timeline = ?,
                updated_at = ?
            WHERE id = ?
        ''', (
            new_status, note, delivery_address,
            delivery_lat, delivery_lng, timeline_json,
            now_str, order_id
        ))
        conn.commit()
        conn.close()
        return True, "Order updated successfully"
    except Exception as e:
        return False, str(e)

def get_order_timeline(order_id):
    """Return parsed timeline list for an order."""
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT status_timeline, created_at, status FROM enquiries WHERE id = ?", (order_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return []
        if row['status_timeline']:
            try:
                return json.loads(row['status_timeline'])
            except Exception:
                pass
        return [{'status': row['status'], 'timestamp': str(row['created_at']), 'note': 'Order created'}]
    except Exception:
        return []

# ============================================================================
# FARMER-TO-BUYER ORDER MANAGEMENT WORKFLOW FUNCTIONS (SECTIONS 1 TO 13)
# ============================================================================

def create_farmer_offer(farmer_id, buyer_id, crop_name, quantity, price_per_kg,
                        harvest_date, quality_description=None, photo=None,
                        delivery_preference='Farmer Pickup', notes=None,
                        requirement_id=None, listing_id=None):
    """
    Save farmer offer to buyer and return (True, offer_dict) or (False, error_msg).
    Generates unique Offer ID (OFF-2026-XXXX) and notifies the buyer.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()

        # Verify farmer exists
        cursor.execute("SELECT id, name, phone, location, district FROM users WHERE id = ?", (farmer_id,))
        farmer = cursor.fetchone()
        if not farmer:
            conn.close()
            return False, "Farmer account not found"

        # Verify buyer exists
        cursor.execute("SELECT id, name, email, phone FROM users WHERE id = ?", (buyer_id,))
        buyer = cursor.fetchone()
        if not buyer:
            conn.close()
            return False, "Buyer account not found"

        offer_code = f"OFF-2026-{uuid.uuid4().hex[:6].upper()}"
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        cursor.execute('''
            INSERT INTO farmer_offers (
                offer_code, requirement_id, farmer_id, buyer_id, listing_id,
                crop_name, quantity, unit, price_per_kg, harvest_date,
                quality_description, photo, delivery_preference, notes,
                status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, ?, 'Pending Buyer Review', ?, ?)
        ''', (
            offer_code, requirement_id, farmer_id, buyer_id, listing_id,
            crop_name, float(quantity), float(price_per_kg), harvest_date,
            quality_description, photo, delivery_preference or 'Farmer Pickup', notes,
            now_str, now_str
        ))
        offer_id = cursor.lastrowid
        conn.commit()

        # Create in-app notification for buyer
        notif_msg = f"Farmer {farmer['name']} has sent a product offer for {quantity} kg of {crop_name} at ₹{price_per_kg}/kg (Offer #{offer_code})."
        create_notification(buyer_id, f"New Offer for {crop_name} 🌾", notif_msg, notif_type='order', link="/buyer/dashboard#offersSection")

        conn.close()
        return True, {
            'id': offer_id,
            'offer_code': offer_code,
            'farmer_id': farmer_id,
            'buyer_id': buyer_id,
            'crop_name': crop_name,
            'quantity': quantity,
            'price_per_kg': price_per_kg,
            'status': 'Pending Buyer Review'
        }
    except Exception as e:
        return False, str(e)

def get_farmer_offers(farmer_id):
    """Retrieve all offers submitted by this farmer."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT fo.*, 
               u.name as buyer_name, u.phone as buyer_phone, u.email as buyer_email,
               br.business_type, br.target_price as req_target_price, br.required_quantity as req_quantity,
               e.id as order_id, e.order_code, e.status as order_status,
               e.delivery_status as order_delivery_status
        FROM farmer_offers fo
        JOIN users u ON fo.buyer_id = u.id
        LEFT JOIN buyer_requirements br ON fo.requirement_id = br.id
        LEFT JOIN enquiries e ON e.offer_id = fo.id
        WHERE fo.farmer_id = ?
        ORDER BY fo.created_at DESC, fo.id DESC
    ''', (farmer_id,))
    offers = cursor.fetchall()
    conn.close()
    return offers

def get_buyer_received_offers(buyer_id):
    """Retrieve all incoming offers received by this buyer."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT fo.*,
               u.name as farmer_name, u.phone as farmer_phone, u.location as farmer_location, u.district as farmer_district,
               br.business_type, br.crop_name as req_crop_name, br.target_price as req_target_price, br.required_quantity as req_quantity,
               e.id as order_id, e.order_code, e.status as order_status
        FROM farmer_offers fo
        JOIN users u ON fo.farmer_id = u.id
        LEFT JOIN buyer_requirements br ON fo.requirement_id = br.id
        LEFT JOIN enquiries e ON e.offer_id = fo.id
        WHERE fo.buyer_id = ?
        ORDER BY fo.created_at DESC, fo.id DESC
    ''', (buyer_id,))
    offers = cursor.fetchall()
    conn.close()
    return offers

def get_offer_by_id(offer_id):
    """Retrieve a single offer with farmer and buyer details."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT fo.*,
               f.name as farmer_name, f.phone as farmer_phone, f.email as farmer_email, f.location as farmer_location, f.district as farmer_district,
               b.name as buyer_name, b.phone as buyer_phone, b.email as buyer_email, b.location as buyer_location,
               e.id as order_id, e.order_code
        FROM farmer_offers fo
        JOIN users f ON fo.farmer_id = f.id
        JOIN users b ON fo.buyer_id = b.id
        LEFT JOIN enquiries e ON e.offer_id = fo.id
        WHERE fo.id = ?
    ''', (offer_id,))
    offer = cursor.fetchone()
    conn.close()
    return offer

def accept_farmer_offer(offer_id, buyer_id):
    """
    Buyer accepts farmer offer:
    - Validates offer and prevents duplicate order creation
    - Creates unique order in enquiries with ORD-2026-XXXX code
    - Generates 6-digit Handover OTP and secure QR code token
    - Initializes the 11-stage status_timeline
    - Sets order status to Confirmed
    - Updates offer status to Accepted
    - Sends notifications to both parties
    """
    import random
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM farmer_offers WHERE id = ?", (offer_id,))
        offer = cursor.fetchone()
        if not offer:
            conn.close()
            return False, "Offer not found", None

        if offer['buyer_id'] != buyer_id:
            conn.close()
            return False, "Unauthorized: you can only accept offers sent to you", None

        # Prevent duplicate order creation if already accepted
        if offer['status'] == 'Accepted':
            cursor.execute("SELECT id, order_code FROM enquiries WHERE offer_id = ?", (offer_id,))
            existing = cursor.fetchone()
            conn.close()
            if existing:
                return True, f"Offer already accepted (Order #{existing['order_code'] or existing['id']})", existing['id']

        # Get buyer details
        cursor.execute("SELECT id, name, phone, email, location FROM users WHERE id = ?", (buyer_id,))
        buyer = cursor.fetchone()

        # Get farmer details
        cursor.execute("SELECT id, name, phone, location, district, pin_code FROM users WHERE id = ?", (offer['farmer_id'],))
        farmer = cursor.fetchone()

        # Ensure valid listing_id for relational integrity with existing modules
        listing_id = offer['listing_id']
        if not listing_id:
            cursor.execute("""
                SELECT id FROM listings 
                WHERE farmer_id = ? AND crop_name LIKE ? AND status = 'Available'
                LIMIT 1
            """, (offer['farmer_id'], f"%{offer['crop_name']}%"))
            matched = cursor.fetchone()
            if matched:
                listing_id = matched['id']
            else:
                farmer_pin = '641001'
                if farmer and 'pin_code' in farmer.keys() and farmer['pin_code']:
                    farmer_pin = str(farmer['pin_code'])
                cursor.execute("""
                    INSERT INTO listings (
                        farmer_id, crop_name, category, photo, quantity, unit,
                        price_per_unit, harvest_date, village_town, district, pin_code,
                        farmer_name, farmer_phone, description, status
                    ) VALUES (?, ?, 'Vegetables', ?, ?, 'kg', ?, ?, ?, ?, ?, ?, ?, ?, 'Available')
                """, (
                    offer['farmer_id'], offer['crop_name'], offer['photo'],
                    offer['quantity'], offer['price_per_kg'], offer['harvest_date'],
                    farmer['location'] or 'Farmgate', farmer['district'] or 'Tamil Nadu',
                    farmer_pin,
                    farmer['name'], farmer['phone'],
                    offer['notes'] or f"Harvest offer {offer['offer_code']}"
                ))
                listing_id = cursor.lastrowid

        final_qty = offer['counter_quantity'] if (offer['status'] == 'Counter Offered' and offer['counter_quantity']) else offer['quantity']
        final_price = offer['counter_price'] if (offer['status'] == 'Counter Offered' and offer['counter_price']) else offer['price_per_kg']
        total_price = round(float(final_qty) * float(final_price), 2)

        order_code = f"ORD-2026-{uuid.uuid4().hex[:6].upper()}"
        handover_otp = f"{random.randint(100000, 999999)}"
        handover_qr_token = str(uuid.uuid4())
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        initial_timeline = [
            {
                'status': 'Offer Submitted',
                'timestamp': str(offer['created_at']),
                'actor': 'Farmer',
                'note': f"Farmer submitted offer {offer['offer_code']} for {offer['quantity']} kg @ ₹{offer['price_per_kg']}/kg"
            },
            {
                'status': 'Buyer Accepted',
                'timestamp': now_str,
                'actor': 'Buyer',
                'note': f"Buyer accepted offer. Final terms: {final_qty} kg @ ₹{final_price}/kg"
            },
            {
                'status': 'Order Confirmed',
                'timestamp': now_str,
                'actor': 'System',
                'note': f"Order #{order_code} confirmed. Total value: ₹{total_price:,.2f}"
            }
        ]
        timeline_json = json.dumps(initial_timeline)

        cursor.execute('''
            INSERT INTO enquiries (
                listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
                offered_price, requested_quantity, delivery_preference, total_price,
                message, status, order_code, offer_id,
                harvest_status, delivery_mode, delivery_status,
                handover_otp, handover_qr_token, handover_verified,
                payment_method, payment_status, status_timeline,
                created_at, updated_at
            ) VALUES (
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?,
                ?, 'Confirmed', ?, ?,
                'Harvest Pending', ?, 'Pending',
                ?, ?, 0,
                'COD', 'Unpaid', ?,
                ?, ?
            )
        ''', (
            listing_id, buyer['id'], buyer['name'], buyer['phone'], buyer['email'],
            final_price, final_qty, offer['delivery_preference'] or 'Farmer Pickup', total_price,
            f"Order confirmed from offer {offer['offer_code']}", order_code, offer['id'],
            offer['delivery_preference'] or 'Farmer Pickup',
            handover_otp, handover_qr_token, timeline_json,
            now_str, now_str
        ))
        order_id = cursor.lastrowid

        # Update offer status to Accepted
        cursor.execute('''
            UPDATE farmer_offers
            SET status = 'Accepted', updated_at = ?
            WHERE id = ?
        ''', (now_str, offer_id))

        conn.commit()

        # Notify Farmer
        notif_msg = f"🎉 Great news! Buyer {buyer['name']} accepted your offer for {final_qty} kg of {offer['crop_name']}. Order #{order_code} is confirmed!"
        create_notification(offer['farmer_id'], "Offer Accepted! 🤝 Order Confirmed", notif_msg, notif_type='order', link=f"/order/track/{order_id}")

        # Notify Buyer
        buyer_notif = f"Order #{order_code} confirmed with farmer {farmer['name']}. Total: ₹{total_price:,.2f}."
        create_notification(buyer['id'], f"Order #{order_code} Confirmed ✅", buyer_notif, notif_type='order', link=f"/order/track/{order_id}")

        conn.close()
        return True, "Offer accepted and order confirmed!", order_id
    except Exception as e:
        return False, str(e), None

def reject_farmer_offer(offer_id, buyer_id, rejection_reason):
    """Buyer rejects a farmer offer with a reason."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM farmer_offers WHERE id = ?", (offer_id,))
        offer = cursor.fetchone()
        if not offer or offer['buyer_id'] != buyer_id:
            conn.close()
            return False, "Offer not found or unauthorized"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        cursor.execute('''
            UPDATE farmer_offers
            SET status = 'Rejected', rejection_reason = ?, updated_at = ?
            WHERE id = ?
        ''', (rejection_reason or 'Buyer declined this offer at this time', now_str, offer_id))
        conn.commit()

        # Notify farmer
        create_notification(
            offer['farmer_id'],
            f"Offer Update: {offer['crop_name']}",
            f"Buyer was unable to accept Offer #{offer['offer_code']}. Reason: {rejection_reason or 'Price / Terms mismatch'}.",
            notif_type='info',
            link="/farmer/dashboard#offersSection"
        )
        conn.close()
        return True, "Offer rejected"
    except Exception as e:
        return False, str(e)

def counter_farmer_offer(offer_id, buyer_id, counter_price, counter_quantity, counter_notes=None):
    """Buyer proposes a Counter Offer with adjusted price and/or quantity."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM farmer_offers WHERE id = ?", (offer_id,))
        offer = cursor.fetchone()
        if not offer or offer['buyer_id'] != buyer_id:
            conn.close()
            return False, "Offer not found or unauthorized"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        cursor.execute('''
            UPDATE farmer_offers
            SET status = 'Counter Offered',
                counter_price = ?,
                counter_quantity = ?,
                counter_notes = ?,
                updated_at = ?
            WHERE id = ?
        ''', (float(counter_price), float(counter_quantity), counter_notes, now_str, offer_id))
        conn.commit()

        # Notify farmer
        notif_msg = f"Buyer sent a Counter Offer for #{offer['offer_code']}: ₹{counter_price}/kg for {counter_quantity} kg. Review and respond in your dashboard."
        create_notification(
            offer['farmer_id'],
            f"Counter Offer Received: {offer['crop_name']} 💬",
            notif_msg,
            notif_type='order',
            link="/farmer/dashboard#offersSection"
        )
        conn.close()
        return True, "Counter offer sent to farmer"
    except Exception as e:
        return False, str(e)

def farmer_respond_counter_offer(offer_id, farmer_id, action):
    """Farmer accepts or declines a buyer's counter offer."""
    if action == 'accept':
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM farmer_offers WHERE id = ?", (offer_id,))
        offer = cursor.fetchone()
        conn.close()
        if not offer or offer['farmer_id'] != farmer_id:
            return False, "Offer not found or unauthorized", None
        return accept_farmer_offer(offer_id, offer['buyer_id'])
    else:
        conn = get_db()
        cursor = conn.cursor()
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        cursor.execute("UPDATE farmer_offers SET status = 'Rejected', updated_at = ? WHERE id = ? AND farmer_id = ?", (now_str, offer_id, farmer_id))
        conn.commit()
        conn.close()
        return True, "Counter offer declined", None

def update_order_harvest_and_quality(order_id, harvest_status, harvested_qty=None, harvest_notes=None, fresh_image=None, actor='Farmer'):
    """
    Farmer updates harvest progress:
    - 'Harvest Pending'
    - 'Harvesting in Progress'
    - 'Ready for Quality Check'
    - 'Quality Approved'
    Appends entry to 11-stage status_timeline and notifies buyer.
    """
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM enquiries WHERE id = ?", (order_id,))
        order = cursor.fetchone()
        if not order:
            conn.close()
            return False, "Order not found"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        timeline = []
        if order['status_timeline']:
            try:
                timeline = json.loads(order['status_timeline'])
            except Exception:
                timeline = []

        timeline_note = harvest_notes or f"Harvest status updated to {harvest_status}"
        if harvested_qty:
            timeline_note += f" (Harvested weight: {harvested_qty} kg)"

        milestone_status = harvest_status
        if harvest_status == 'Harvesting in Progress':
            milestone_status = 'Harvesting Started'

        timeline.append({
            'status': milestone_status,
            'timestamp': now_str,
            'actor': actor,
            'note': timeline_note
        })

        cursor.execute('''
            UPDATE enquiries
            SET harvest_status = ?,
                harvested_quantity = COALESCE(?, harvested_quantity),
                harvest_notes = COALESCE(?, harvest_notes),
                fresh_product_image = COALESCE(?, fresh_product_image),
                status_timeline = ?,
                updated_at = ?
            WHERE id = ?
        ''', (
            harvest_status,
            float(harvested_qty) if harvested_qty else None,
            harvest_notes,
            fresh_image,
            json.dumps(timeline),
            now_str,
            order_id
        ))
        conn.commit()

        # Notify buyer
        if harvest_status == 'Ready for Quality Check':
            notif_title = f"Quality Check Ready: Order #{order['order_code'] or order['id']} 🔍"
            notif_msg = f"Farmer has harvested fresh produce ({harvested_qty or order['requested_quantity']} kg). Please review and approve quality."
        else:
            notif_title = f"Harvest Update: Order #{order['order_code'] or order['id']} 🌾"
            notif_msg = f"Harvest progress: '{harvest_status}'."
        create_notification(order['buyer_id'], notif_title, notif_msg, notif_type='order', link=f"/order/track/{order_id}")

        conn.close()
        return True, "Harvest & Quality updated successfully"
    except Exception as e:
        return False, str(e)

def buyer_quality_decision(order_id, buyer_id, decision, notes=None):
    """Buyer approves produce quality or reports an issue."""
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM enquiries WHERE id = ?", (order_id,))
        order = cursor.fetchone()
        if not order or order['buyer_id'] != buyer_id:
            conn.close()
            return False, "Order not found or unauthorized"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        timeline = []
        if order['status_timeline']:
            try:
                timeline = json.loads(order['status_timeline'])
            except Exception:
                timeline = []

        if decision == 'approve':
            new_harvest_status = 'Quality Approved'
            timeline.append({
                'status': 'Quality Approved',
                'timestamp': now_str,
                'actor': 'Buyer',
                'note': notes or "Buyer reviewed and approved produce freshness and quality."
            })
            notif_title = f"Quality Approved! Order #{order['order_code'] or order['id']} ✅"
            notif_msg = "Buyer has approved produce quality. You can now schedule pickup / delivery."
        else:
            new_harvest_status = 'Quality Issue'
            timeline.append({
                'status': 'Quality Issue Raised',
                'timestamp': now_str,
                'actor': 'Buyer',
                'note': notes or "Buyer raised a quality concern on the harvest."
            })
            notif_title = f"Quality Concern on Order #{order['order_code'] or order['id']} ⚠️"
            notif_msg = f"Buyer reported: {notes or 'Please check fresh harvest details.'}"

        cursor.execute('''
            UPDATE enquiries
            SET harvest_status = ?,
                status_timeline = ?,
                updated_at = ?
            WHERE id = ?
        ''', (new_harvest_status, json.dumps(timeline), now_str, order_id))
        conn.commit()

        cursor.execute("SELECT farmer_id FROM listings WHERE id = ?", (order['listing_id'],))
        listing = cursor.fetchone()
        if listing:
            create_notification(listing['farmer_id'], notif_title, notif_msg, notif_type='urgent_risk' if decision != 'approve' else 'order', link=f"/order/track/{order_id}")

        conn.close()
        return True, "Quality decision recorded successfully"
    except Exception as e:
        return False, str(e)

def update_order_delivery_schedule(order_id, delivery_mode=None, pickup_datetime=None,
                                    delivery_partner=None, delivery_status=None,
                                    notes=None, actor='Buyer'):
    """Update pickup and delivery logistics schedule and status."""
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT e.*, l.farmer_id FROM enquiries e JOIN listings l ON e.listing_id = l.id WHERE e.id = ?", (order_id,))
        order = cursor.fetchone()
        if not order:
            conn.close()
            return False, "Order not found"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        timeline = []
        if order['status_timeline']:
            try:
                timeline = json.loads(order['status_timeline'])
            except Exception:
                timeline = []

        if delivery_status:
            timeline_note = notes or f"Delivery status updated to {delivery_status}"
            timeline.append({
                'status': delivery_status,
                'timestamp': now_str,
                'actor': actor,
                'note': timeline_note
            })

        cursor.execute('''
            UPDATE enquiries
            SET delivery_mode = COALESCE(?, delivery_mode),
                pickup_datetime = COALESCE(?, pickup_datetime),
                delivery_partner = COALESCE(?, delivery_partner),
                delivery_status = COALESCE(?, delivery_status),
                status = CASE 
                    WHEN ? IN ('In Transit', 'Out for Delivery') THEN 'In Transit'
                    WHEN ? = 'Delivered' THEN 'Delivered'
                    ELSE status END,
                status_timeline = ?,
                updated_at = ?
            WHERE id = ?
        ''', (
            delivery_mode, pickup_datetime, delivery_partner, delivery_status,
            delivery_status, delivery_status,
            json.dumps(timeline), now_str, order_id
        ))
        conn.commit()

        msg = f"Logistics update for Order #{order['order_code'] or order['id']}: {delivery_status or delivery_mode}."
        create_notification(order['buyer_id'], "Logistics Update 🚚", msg, notif_type='order', link=f"/order/track/{order_id}")
        create_notification(order['farmer_id'], "Logistics Update 🚚", msg, notif_type='order', link=f"/order/track/{order_id}")

        conn.close()
        return True, "Delivery logistics updated successfully"
    except Exception as e:
        return False, str(e)

def verify_order_handover(order_id, otp_or_token, delivered_quantity, user_id=None):
    """
    Secure product handover verification:
    - Validates 6-digit OTP or QR token
    - Prevents duplicate verification
    - Records delivered_quantity and timestamp
    - Updates order status to Delivered (or Completed if paid)
    - Appends Delivered milestone to 11-stage timeline
    """
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT e.*, l.farmer_id 
            FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            WHERE e.id = ?
        """, (order_id,))
        order = cursor.fetchone()
        if not order:
            conn.close()
            return False, "Order not found"

        if order['handover_verified'] == 1:
            conn.close()
            return False, f"Handover was already verified on {order['handover_at']}"

        entered = str(otp_or_token).strip()
        expected_otp = str(order['handover_otp']).strip() if order['handover_otp'] else None
        expected_token = str(order['handover_qr_token']).strip() if order['handover_qr_token'] else None

        if entered != expected_otp and entered != expected_token:
            conn.close()
            return False, "Invalid Handover OTP or QR Code. Please double-check with counterpart."

        try:
            deliv_qty = float(delivered_quantity)
            if deliv_qty <= 0:
                conn.close()
                return False, "Delivered quantity must be greater than 0 kg"
        except (ValueError, TypeError):
            conn.close()
            return False, "Please provide a valid delivered quantity in kg"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        timeline = []
        if order['status_timeline']:
            try:
                timeline = json.loads(order['status_timeline'])
            except Exception:
                timeline = []

        timeline.append({
            'status': 'Delivered',
            'timestamp': now_str,
            'actor': 'Counterparties',
            'note': f"Product Handover Verified via OTP. Delivered Quantity: {deliv_qty} kg"
        })

        is_paid = order['payment_status'] in ['Paid', 'Payment Verified']
        new_status = 'Completed' if is_paid else 'Delivered'
        if is_paid:
            timeline.append({
                'status': 'Order Completed',
                'timestamp': now_str,
                'actor': 'System',
                'note': "Both handover verification and payment are complete. Order successfully fulfilled."
            })

        cursor.execute('''
            UPDATE enquiries
            SET handover_verified = 1,
                handover_at = ?,
                delivered_quantity = ?,
                delivery_status = 'Delivered',
                status = ?,
                status_timeline = ?,
                updated_at = ?
            WHERE id = ?
        ''', (now_str, deliv_qty, new_status, json.dumps(timeline), now_str, order_id))

        conn.commit()

        # Notify both parties
        title = f"Handover Verified! Order #{order['order_code'] or order['id']} 🤝"
        msg = f"Delivery verified successfully ({deliv_qty} kg received)."
        create_notification(order['farmer_id'], title, msg, notif_type='order', link=f"/order/track/{order_id}")
        create_notification(order['buyer_id'], title, msg, notif_type='order', link=f"/order/track/{order_id}")

        conn.close()
        return True, "Product handover verified successfully!"
    except Exception as e:
        return False, str(e)

def build_11_stage_timeline(order, timeline_entries=None):
    """
    Constructs the 11-stage vertical progress timeline:
    1. Offer Submitted
    2. Buyer Accepted
    3. Order Confirmed
    4. Harvesting Started
    5. Quality Approved
    6. Pickup Scheduled
    7. Product Picked Up
    8. In Transit
    9. Delivered
    10. Payment Verified
    11. Order Completed
    """
    import json
    order = dict(order) if order is not None else {}
    if timeline_entries is None and order.get('status_timeline'):
        try:
            timeline_entries = json.loads(order['status_timeline'])
        except Exception:
            timeline_entries = []
    timeline_entries = timeline_entries or []

    entry_map = {}
    for entry in timeline_entries:
        status_name = (entry.get('status') or '').strip().lower()
        entry_map[status_name] = entry

    stages = [
        {'id': 1, 'name': 'Offer Submitted', 'icon': '📝', 'default_actor': 'Farmer'},
        {'id': 2, 'name': 'Buyer Accepted', 'icon': '🤝', 'default_actor': 'Buyer'},
        {'id': 3, 'name': 'Order Confirmed', 'icon': '✅', 'default_actor': 'System'},
        {'id': 4, 'name': 'Harvesting Started', 'icon': '🌾', 'default_actor': 'Farmer'},
        {'id': 5, 'name': 'Quality Approved', 'icon': '🔍', 'default_actor': 'Buyer'},
        {'id': 6, 'name': 'Pickup Scheduled', 'icon': '📅', 'default_actor': 'Buyer'},
        {'id': 7, 'name': 'Product Picked Up', 'icon': '📦', 'default_actor': 'Logistics'},
        {'id': 8, 'name': 'In Transit', 'icon': '🚚', 'default_actor': 'Logistics'},
        {'id': 9, 'name': 'Delivered', 'icon': '📍', 'default_actor': 'Farmer & Buyer'},
        {'id': 10, 'name': 'Payment Verified', 'icon': '💳', 'default_actor': 'Razorpay / Bank'},
        {'id': 11, 'name': 'Order Completed', 'icon': '🎉', 'default_actor': 'System'}
    ]

    status = (order.get('status') or '').strip()
    harvest_status = (order.get('harvest_status') or '').strip()
    delivery_status = (order.get('delivery_status') or '').strip()
    payment_status = (order.get('payment_status') or '').strip()
    handover_verified = bool(order.get('handover_verified'))

    completed_flags = [False] * 12

    # 1. Offer Submitted
    if 'offer submitted' in entry_map or order.get('offer_id'):
        completed_flags[1] = True
    else:
        completed_flags[1] = True

    # 2. Buyer Accepted
    if 'buyer accepted' in entry_map or status in ['Confirmed', 'Accepted', 'Packed', 'Shipped', 'Delivered', 'Completed', 'Ready for Pickup', 'In Transit']:
        completed_flags[2] = True

    # 3. Order Confirmed
    if 'order confirmed' in entry_map or status in ['Confirmed', 'Accepted', 'Packed', 'Shipped', 'Delivered', 'Completed', 'Ready for Pickup', 'In Transit']:
        completed_flags[3] = True

    # 4. Harvesting Started
    if 'harvesting started' in entry_map or 'harvesting in progress' in entry_map or harvest_status in ['Harvesting in Progress', 'Ready for Quality Check', 'Quality Approved']:
        completed_flags[4] = True

    # 5. Quality Approved
    if 'quality approved' in entry_map or harvest_status == 'Quality Approved':
        completed_flags[5] = True

    # 6. Pickup Scheduled
    if 'pickup scheduled' in entry_map or order.get('pickup_datetime') or delivery_status in ['Pickup Scheduled', 'Ready for Pickup', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered']:
        completed_flags[6] = True

    # 7. Product Picked Up
    if 'product picked up' in entry_map or 'picked up' in entry_map or delivery_status in ['Picked Up', 'In Transit', 'Out for Delivery', 'Delivered'] or status in ['Packed', 'Shipped', 'Delivered', 'Completed']:
        completed_flags[7] = True

    # 8. In Transit
    if 'in transit' in entry_map or 'out for delivery' in entry_map or delivery_status in ['In Transit', 'Out for Delivery', 'Delivered'] or status in ['Shipped', 'Delivered', 'Completed']:
        completed_flags[8] = True

    # 9. Delivered
    if 'delivered' in entry_map or handover_verified or delivery_status == 'Delivered' or status in ['Delivered', 'Completed']:
        completed_flags[9] = True

    # 10. Payment Verified
    if 'payment verified' in entry_map or payment_status in ['Paid', 'Payment Verified', 'COD Pending', 'COD Verified']:
        completed_flags[10] = True

    # 11. Order Completed
    if 'order completed' in entry_map or (completed_flags[9] and completed_flags[10]) or status == 'Completed':
        completed_flags[11] = True

    active_stage_id = 11
    for st in stages:
        if not completed_flags[st['id']]:
            active_stage_id = st['id']
            break

    result = []
    for st in stages:
        sid = st['id']
        is_done = completed_flags[sid]
        is_active = (sid == active_stage_id and not completed_flags[11]) or (sid == 11 and completed_flags[11])

        matched_entry = entry_map.get(st['name'].lower())
        timestamp = matched_entry.get('timestamp') if matched_entry else None
        note = matched_entry.get('note') if matched_entry else None
        actor = matched_entry.get('actor') if matched_entry else st['default_actor']

        if not timestamp and is_done:
            timestamp = str(order.get('created_at') or '')

        if not note:
            if is_done:
                note = f"{st['name']} completed successfully."
            elif is_active:
                note = f"Action in progress: awaiting {st['default_actor'].lower()}."
            else:
                note = f"Pending previous stages."

        result.append({
            'step_num': sid,
            'name': st['name'],
            'icon': st['icon'],
            'actor': actor,
            'is_completed': is_done,
            'is_current': is_active and not is_done,
            'is_pending': not is_done and not is_active,
            'timestamp': timestamp,
            'note': note
        })

    return result


def seed_db():
    conn = get_db()
    cursor = conn.cursor()

    # Check if users already exist
    cursor.execute("SELECT COUNT(*) FROM users")
    if cursor.fetchone()[0] > 0:
        # Still check and seed buyer_requirements and notifications if needed
        seed_buyer_requirements(conn)
        conn.close()
        return

    # Seed Users with bcrypt hashing
    admin_email = os.environ.get('ADMIN_EMAIL', 'Pp274142@gmail.com').strip().lower()
    admin_pw_plain = os.environ.get('ADMIN_PASSWORD', 'praveen16')
    try:
        import bcrypt
        admin_pw = bcrypt.hashpw(admin_pw_plain.encode('utf-8'), bcrypt.gensalt(12)).decode('utf-8')
        farmer_pw = bcrypt.hashpw(b"farmer123", bcrypt.gensalt(12)).decode('utf-8')
        buyer_pw = bcrypt.hashpw(b"buyer123", bcrypt.gensalt(12)).decode('utf-8')
    except Exception:
        admin_pw = generate_password_hash(admin_pw_plain)
        farmer_pw = generate_password_hash("farmer123")
        buyer_pw = generate_password_hash("buyer123")

    users_data = [
        # Exactly ONE Authorized Admin Account
        ("Platform Administrator", admin_email, admin_pw, "admin", "9842100001", "Chennai Head Office", "600001", "Platform Admin"),
        # Farmers
        ("Muthuvel Karuppan", "muthu.farmer@gmail.com", farmer_pw, "farmer", "9842112345", "Ottanchathiram", "624619", "Smallholder Farmer"),
        ("Selvi Shanmugam", "selvi.farms@gmail.com", farmer_pw, "farmer", "9443256789", "Rayakottai", "635116", "Vegetable Grower"),
        ("Ramanathan K.", "raman.ooty@gmail.com", farmer_pw, "farmer", "9789012345", "Ketti Valley", "643215", "Hill Produce Farmer"),
        ("Kandasamy P.", "kandasamy.coconuts@gmail.com", farmer_pw, "farmer", "9488123456", "Anamalai", "642104", "Coconut Grower"),
        # Buyers
        ("Saravana Bhavan Procurement", "saravana.hotel@gmail.com", buyer_pw, "buyer", "9840012345", "Madurai City", "625001", "Hotels and Restaurants"),
        ("Kumar Daily Fresh Mart", "kumar.mart@gmail.com", buyer_pw, "buyer", "9841122334", "RS Puram, Coimbatore", "641002", "Supermarkets"),
        ("Annapoorna Catering Services", "annapoorna.caterers@gmail.com", buyer_pw, "buyer", "9894455667", "Tirupur", "641601", "Hotels and Restaurants"),
        ("Sakthi Food Processing Ltd", "sakthi.processing@gmail.com", buyer_pw, "buyer", "9788001122", "Perundurai", "638052", "Food Processing Companies")
    ]

    cursor.executemany('''
        INSERT INTO users (name, email, password_hash, role, phone, location, pin_code, user_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', users_data)

    conn.commit()

    # Get IDs of created users
    cursor.execute("SELECT id, email FROM users")
    user_map = {row['email']: row['id'] for row in cursor.fetchall()}

    now = datetime.now()
    four_days_ago = (now - timedelta(days=4)).strftime('%Y-%m-%d %H:%M:%S')
    five_days_ago = (now - timedelta(days=5)).strftime('%Y-%m-%d %H:%M:%S')
    three_days_ago = (now - timedelta(days=3)).strftime('%Y-%m-%d %H:%M:%S')
    one_day_ago = (now - timedelta(days=1)).strftime('%Y-%m-%d %H:%M:%S')
    today_str = now.strftime('%Y-%m-%d %H:%M:%S')

    harvest_4d = (now - timedelta(days=5)).strftime('%Y-%m-%d')
    harvest_5d = (now - timedelta(days=6)).strftime('%Y-%m-%d')
    harvest_3d = (now - timedelta(days=3)).strftime('%Y-%m-%d')
    harvest_1d = (now - timedelta(days=1)).strftime('%Y-%m-%d')
    harvest_today = now.strftime('%Y-%m-%d')
    harvest_20d = (now - timedelta(days=20)).strftime('%Y-%m-%d')

    fresh_tomatoes = (now + timedelta(days=2)).strftime('%Y-%m-%d')
    fresh_onions = (now + timedelta(days=14)).strftime('%Y-%m-%d')
    fresh_carrots = (now + timedelta(days=5)).strftime('%Y-%m-%d')
    fresh_coconuts = (now + timedelta(days=10)).strftime('%Y-%m-%d')
    fresh_jasmine = (now + timedelta(days=1)).strftime('%Y-%m-%d')

    listings_data = [
        # Listing 1: 4 days old -> Needs Attention!
        (
            user_map['selvi.farms@gmail.com'],
            "Krishnagiri Hybrid Country Tomatoes",
            "Vegetables",
            "tomatoes.jpg",
            850.0,
            "kg",
            18.0,
            28.0,
            harvest_4d,
            fresh_tomatoes,
            "Rayakottai",
            "Krishnagiri",
            "Tamil Nadu",
            "635116",
            "Selvi Shanmugam",
            "9443256789",
            "9443256789",
            "Firm, naturally ripened farm-fresh red country tomatoes. 850 kg available in 34 wooden crates. Needs swift buyer clearance due to bumper harvest. Perfect for hotels, restaurants, sauce makers, and vegetable retailers.",
            "Needs Attention",
            "Available",
            0,
            four_days_ago,
            four_days_ago
        ),
        # Listing 2: 4 days old -> Needs Attention!
        (
            user_map['muthu.farmer@gmail.com'],
            "Dindigul Bellary Small Onions (Shallots / Chinna Vengayam)",
            "Vegetables",
            "shallots.jpg",
            1200.0,
            "kg",
            42.0,
            60.0,
            harvest_5d,
            fresh_onions,
            "Ottanchathiram",
            "Dindigul",
            "Tamil Nadu",
            "624619",
            "Muthuvel Karuppan",
            "9842112345",
            "9842112345",
            "Top-grade pungent small onions dried and sorted into 40kg gunny bags. High shelf life if kept dry. Price discounted for bulk wholesale buyers to prevent storage loss.",
            "Needs Attention",
            "Available",
            0,
            four_days_ago,
            four_days_ago
        ),
        # Listing 3: 1 day old -> Fresh Listing!
        (
            user_map['raman.ooty@gmail.com'],
            "Ooty Mountain Crispy Carrots",
            "Vegetables",
            "carrots.jpg",
            500.0,
            "kg",
            35.0,
            50.0,
            harvest_1d,
            fresh_carrots,
            "Ketti Valley",
            "Nilgiris",
            "Tamil Nadu",
            "643215",
            "Ramanathan K.",
            "9789012345",
            "9789012345",
            "Sweet, crunchy high-altitude Ooty carrots washed and crated straight from the mountain slopes. Suitable for supermarkets, hotels, and cold-pressed juice shops.",
            "Normal",
            "Available",
            0,
            one_day_ago,
            one_day_ago
        ),
        # Listing 4: 3 days old -> Urgent Sale!
        (
            user_map['kandasamy.coconuts@gmail.com'],
            "Pollachi Grade-A Tender Coconuts (Elaneer)",
            "Fruits",
            "coconuts.jpg",
            1500.0,
            "Pieces / Bunches",
            32.0,
            45.0,
            harvest_3d,
            fresh_coconuts,
            "Anamalai",
            "Coimbatore",
            "Tamil Nadu",
            "642104",
            "Kandasamy P.",
            "9488123456",
            "9488123456",
            "Sweet coconut water, tender jelly pulp, freshly cut bunches from 20-year old native palm trees. Ready for direct bulk pickup or dispatch across Tamil Nadu.",
            "Needs Attention",
            "Available",
            0,
            three_days_ago,
            three_days_ago
        ),
        # Listing 5: Today -> New Listing!
        (
            user_map['muthu.farmer@gmail.com'],
            "Madurai Fragrant Malli (Jasmine Buds)",
            "Flowers",
            "jasmine.jpg",
            60.0,
            "kg",
            380.0,
            550.0,
            harvest_today,
            fresh_jasmine,
            "Thiruparankundram",
            "Madurai",
            "Tamil Nadu",
            "625005",
            "Muthuvel Karuppan",
            "9842112345",
            "9842112345",
            "Intense aroma Madurai Malli buds plucked in early morning cool hours. Best for garland makers, temple trusts, and event decorators.",
            "Urgent Sale",
            "Available",
            0,
            today_str,
            today_str
        ),
        # Listing 6: Sold Produce -> Confirmed Rescued
        (
            user_map['selvi.farms@gmail.com'],
            "Thanjavur Ponni Raw Rice (Deluxe Harvest)",
            "Grains & Pulses",
            "rice.jpg",
            40.0,
            "Bags (25kg)",
            1350.0,
            1600.0,
            harvest_20d,
            None,
            "Kumbakonam",
            "Thanjavur",
            "Tamil Nadu",
            "612001",
            "Selvi Shanmugam",
            "9443256789",
            "9443256789",
            "Traditional Kaveri delta Ponni rice, double-boiled and cleaned. Successfully rescued and sold in bulk.",
            "Normal",
            "Sold",
            1,
            five_days_ago,
            today_str
        )
    ]

    cursor.executemany('''
        INSERT INTO listings (
            farmer_id, crop_name, category, photo, quantity, unit, price_per_unit, original_price,
            harvest_date, estimated_freshness_date, village_town, district, state, pin_code,
            farmer_name, farmer_phone, whatsapp_number, description, urgency_level, status,
            rescued_from_waste, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', listings_data)

    conn.commit()

    # Seed Sample Enquiries / Orders
    cursor.execute("SELECT id, crop_name, price_per_unit FROM listings WHERE crop_name LIKE '%Tomatoes%'")
    tomato_listing = cursor.fetchone()

    cursor.execute("SELECT id, crop_name, price_per_unit FROM listings WHERE crop_name LIKE '%Small Onions%'")
    onion_listing = cursor.fetchone()

    cursor.execute("SELECT id, crop_name, price_per_unit FROM listings WHERE crop_name LIKE '%Ponni%'")
    rice_listing = cursor.fetchone()

    two_days_ago = (now - timedelta(days=2)).strftime('%Y-%m-%d %H:%M:%S')

    enquiries_data = [
        (
            tomato_listing['id'],
            user_map['saravana.hotel@gmail.com'],
            "Saravana Bhavan Procurement",
            "9840012345",
            "saravana.hotel@gmail.com",
            17.0,
            400.0,
            "Direct Pickup / Collection",
            6800.0,
            "Hello Selvi ji, We can take 400 kg immediately for our Madurai branches if you can arrange delivery to the bypass junction. Please confirm.",
            "Pending",
            two_days_ago,
            two_days_ago
        ),
        (
            onion_listing['id'],
            user_map['kumar.mart@gmail.com'],
            "Kumar Daily Fresh Mart",
            "9841122334",
            "kumar.mart@gmail.com",
            40.0,
            1200.0,
            "Self Pickup",
            48000.0,
            "We have transport arriving near Ottanchathiram tomorrow morning. We can lift the entire 1200 kg batch at ₹40/kg instant cash payment.",
            "Accepted",
            one_day_ago,
            one_day_ago
        ),
        (
            rice_listing['id'],
            user_map['annapoorna.caterers@gmail.com'],
            "Annapoorna Catering Services",
            "9894455667",
            "annapoorna.caterers@gmail.com",
            1350.0,
            40.0,
            "Direct Pickup / Collection",
            54000.0,
            "40 bags received and verified in our central warehouse. Payment cleared via NEFT. Thank you!",
            "Completed",
            four_days_ago,
            today_str
        )
    ]

    cursor.executemany('''
        INSERT INTO enquiries (
            listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
            offered_price, requested_quantity, delivery_preference, total_price,
            message, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', enquiries_data)

    # Seed Activity Logs
    logs_data = [
        ("Listing Created", "Selvi Shanmugam listed 850 kg of Krishnagiri Hybrid Country Tomatoes", "selvi.farms@gmail.com"),
        ("Listing Created", "Muthuvel Karuppan listed 1200 kg of Dindigul Bellary Small Onions", "muthu.farmer@gmail.com"),
        ("Enquiry Sent", "Saravana Bhavan enquired for 400 kg Tomatoes", "saravana.hotel@gmail.com"),
        ("Produce Rescued", "40 Bags of Ponni Rice marked as SOLD to Annapoorna Catering", "selvi.farms@gmail.com")
    ]
    cursor.executemany('''
        INSERT INTO activity_logs (action, details, user_email)
        VALUES (?, ?, ?)
    ''', logs_data)

    seed_buyer_requirements(conn)

    conn.commit()
    conn.close()

    try:
        from seed_vegetables import seed_vegetables
        seed_vegetables()
    except Exception as _e:
        print(f"Demo vegetable seed note: {_e}")

def seed_buyer_requirements(conn):
    """Seed procurement requirements from verified Tamil Nadu buyers."""
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM buyer_requirements")
    if cursor.fetchone()[0] > 0:
        return

    cursor.execute("SELECT id, email FROM users WHERE role = 'buyer'")
    buyer_map = {row['email']: row['id'] for row in cursor.fetchall()}

    if not buyer_map:
        return

    requirements_data = [
        (
            buyer_map.get('saravana.hotel@gmail.com', 6),
            "Saravana Bhavan Procurement",
            "Hotels and Restaurants",
            "Country Tomatoes (Nattu Thakkali)",
            "Vegetables",
            500.0,
            "kg",
            20.0,
            "Madurai Central",
            "Madurai",
            "Tamil Nadu",
            "9840012345",
            "Requirement for daily kitchen consumption. Prefer firm red country tomatoes in 25kg crates. Same-day cash settlement upon delivery."
        ),
        (
            buyer_map.get('saravana.hotel@gmail.com', 6),
            "Saravana Bhavan Procurement",
            "Hotels and Restaurants",
            "Small Onions (Chinna Vengayam)",
            "Vegetables",
            300.0,
            "kg",
            45.0,
            "Madurai Central",
            "Madurai",
            "Tamil Nadu",
            "9840012345",
            "High pungency clean shallots needed for sambar preparation. Dried and graded batches preferred."
        ),
        (
            buyer_map.get('kumar.mart@gmail.com', 7),
            "Kumar Daily Fresh Mart",
            "Supermarkets",
            "Ooty Carrots",
            "Vegetables",
            400.0,
            "kg",
            38.0,
            "RS Puram",
            "Coimbatore",
            "Tamil Nadu",
            "9841122334",
            "Fresh washed carrots required for retail chain shelves. Daily morning pickup available across Nilgiris and Coimbatore."
        ),
        (
            buyer_map.get('kumar.mart@gmail.com', 7),
            "Kumar Daily Fresh Mart",
            "Supermarkets",
            "Pollachi Tender Coconuts",
            "Fruits",
            1000.0,
            "Pieces / Bunches",
            34.0,
            "RS Puram",
            "Coimbatore",
            "Tamil Nadu",
            "9841122334",
            "Looking for regular truckload supply directly from coconut orchards in Pollachi / Anamalai."
        ),
        (
            buyer_map.get('annapoorna.caterers@gmail.com', 8),
            "Annapoorna Catering Services",
            "Hotels and Restaurants",
            "Green Chillies & Ginger",
            "Spices & Herbs",
            150.0,
            "kg",
            60.0,
            "Avinashi Road",
            "Tiruppur",
            "Tamil Nadu",
            "9894455667",
            "Medium spicy green chillies and fresh hill ginger for weekly wedding banquet catering."
        ),
        (
            buyer_map.get('sakthi.processing@gmail.com', 9),
            "Sakthi Food Processing Ltd",
            "Food Processing Companies",
            "Bulk Ripe Tomatoes (for Sauce & Puree)",
            "Vegetables",
            2500.0,
            "kg",
            15.0,
            "Perundurai SIPCOT",
            "Erode",
            "Tamil Nadu",
            "9788001122",
            "Industrial procurement: We rescue high-volume surplus and bumper harvest tomatoes. Bulk tanker and crate lifting available at farmgate."
        )
    ]

    cursor.executemany('''
        INSERT INTO buyer_requirements (
            buyer_id, buyer_name, business_type, crop_name, category,
            required_quantity, unit, target_price, village_town, district,
            state, contact_phone, notes, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')
    ''', requirements_data)

    # Seed welcome notifications
    cursor.execute("SELECT id FROM users WHERE role = 'farmer'")
    farmers = cursor.fetchall()
    for f in farmers:
        cursor.execute('''
            INSERT INTO notifications (user_id, title, message, type, link)
            VALUES (?, 'Vanakkam to FarmFresh Rescue!', 'Post your farm harvests or discover nearby hotels, shops, and food processors in Tamil Nadu to sell before spoilage.', 'info', '/farmer/dashboard')
        ''', (f['id'],))

    seed_market_prices(conn)
    seed_weather_alerts(conn)

    conn.commit()

def seed_market_prices(conn):
    """Seed benchmark market prices for Tamil Nadu APMC mandis."""
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM market_prices")
    if cursor.fetchone()[0] > 0:
        return

    today = datetime.now().strftime('%Y-%m-%d')
    prices = [
        # Koyambedu Wholesale Market (Chennai)
        ("Tomatoes", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 24.0, 20.0, 28.0, today, "stable", "kg"),
        ("Country Tomatoes (Nattu Thakkali)", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 22.0, 18.0, 26.0, today, "down", "kg"),
        ("Small Onions (Chinna Vengayam)", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 55.0, 48.0, 62.0, today, "up", "kg"),
        ("Bellary Onions (Periya Vengayam)", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 32.0, 28.0, 36.0, today, "stable", "kg"),
        ("Potatoes", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 30.0, 26.0, 34.0, today, "stable", "kg"),
        ("Ooty Carrots", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 48.0, 42.0, 55.0, today, "up", "kg"),
        ("Brinjal (Kathirikai)", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 28.0, 22.0, 35.0, today, "down", "kg"),
        ("Green Chillies (Pachai Milagai)", "Spices & Herbs", "Koyambedu Wholesale Market", "Chennai", 65.0, 55.0, 75.0, today, "up", "kg"),
        ("Drumsticks (Murungakkai)", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 40.0, 32.0, 50.0, today, "down", "kg"),
        ("Ladies Finger (Bhendi / Vendakkai)", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 32.0, 26.0, 38.0, today, "stable", "kg"),
        ("Cabbage (Muttakose)", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 20.0, 16.0, 24.0, today, "stable", "kg"),
        ("Cauliflower", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 35.0, 28.0, 42.0, today, "down", "kg"),
        ("Beans", "Vegetables", "Koyambedu Wholesale Market", "Chennai", 52.0, 45.0, 60.0, today, "up", "kg"),
        # Ottanchathiram Vegetable Market (Dindigul)
        ("Tomatoes", "Vegetables", "Ottanchathiram Market", "Dindigul", 19.0, 16.0, 22.0, today, "down", "kg"),
        ("Small Onions (Chinna Vengayam)", "Vegetables", "Ottanchathiram Market", "Dindigul", 48.0, 42.0, 54.0, today, "stable", "kg"),
        ("Drumsticks (Murungakkai)", "Vegetables", "Ottanchathiram Market", "Dindigul", 35.0, 28.0, 42.0, today, "stable", "kg"),
        # Pollachi Coconut Market (Coimbatore)
        ("Tender Coconuts (Elaneer)", "Fruits", "Pollachi Regulated Market", "Coimbatore", 35.0, 30.0, 40.0, today, "stable", "piece"),
        # Madurai Flower Market
        ("Madurai Jasmine (Malli)", "Flowers", "Mattuthavani Flower Market", "Madurai", 420.0, 350.0, 500.0, today, "up", "kg"),
    ]
    cursor.executemany('''
        INSERT INTO market_prices (crop_name, category, market_name, district, modal_price, min_price, max_price, price_date, trend, unit)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', prices)
    conn.commit()

def seed_weather_alerts(conn):
    """Seed real-time agro-climatic advisories for Tamil Nadu."""
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM weather_alerts")
    if cursor.fetchone()[0] > 0:
        return

    today = datetime.now().date()
    valid_until = (today + timedelta(days=5)).strftime('%Y-%m-%d')
    alerts = [
        ("Krishnagiri", "Warning", "Moderate to Heavy Rainfall", 28.5, 75,
         "Rainfall Alert for Tomato & Vegetable Farmers",
         "Forecast of 45-60mm precipitation over next 48 hours. Harvest ripe tomatoes immediately to prevent fruit cracking, fungal rot, and waterlogged soil damage.",
         "Tomatoes, Chillies, Beans", valid_until),
        ("Dindigul", "Advisory", "High Humidity & Intermittent Showers", 31.0, 60,
         "Shallot & Onion Curing Advisory",
         "High humidity may trigger fungal neck rot in harvested shallots. Shift all drying small onions to elevated ventilated crates under covered sheds.",
         "Small Onions, Drumsticks", valid_until),
        ("Nilgiris", "Info", "Cool Mountain Mist", 16.0, 25,
         "Favorable Hill Crop Conditions",
         "Crisp cool weather ideal for carrot, cabbage and beetroot harvesting. Root vegetables can be harvested in early morning hours for crisp shelf life.",
         "Carrots, Potatoes, Cabbage", valid_until),
        ("Coimbatore", "Advisory", "Breezy & Warm", 33.0, 20,
         "Coconut Orchard Hydration Advisory",
         "Dry warm weather with moderate wind speeds. Tender coconuts in high demand across urban retail chains.",
         "Tender Coconuts, Bananas", valid_until),
        ("Thanjavur", "Info", "Sunny Kaveri Basin", 34.0, 15,
         "Grain Storage Weather",
         "Dry sunny conditions ideal for grain sun-drying and direct warehouse dispatch.",
         "Paddy, Pulses", valid_until),
    ]
    cursor.executemany('''
        INSERT INTO weather_alerts (district, severity, condition, temperature, rainfall_prob, title, advice, affected_crops, valid_until)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', alerts)
    conn.commit()

# ==========================================
# Real-Time Payments, Transactions & Invoices
# ==========================================

def create_payment_record(order_id, listing_id, buyer_id, farmer_id, amount, subtotal,
                          delivery_charges=0, payment_method='Online', razorpay_order_id=None,
                          idempotency_key=None):
    """Create a new payment transaction record."""
    txn_id = f"TXN-FFR-{int(time.time())}-{uuid.uuid4().hex[:6].upper()}"
    status = 'COD Pending' if payment_method == 'COD' else 'Pending'
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO payments (
                order_id, listing_id, buyer_id, farmer_id, transaction_id,
                razorpay_order_id, payment_method, amount, subtotal, delivery_charges,
                payment_status, idempotency_key
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (order_id, listing_id, buyer_id, farmer_id, txn_id, razorpay_order_id,
              payment_method, amount, subtotal, delivery_charges, status, idempotency_key))
        payment_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return {'success': True, 'payment_id': payment_id, 'transaction_id': txn_id, 'status': status}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def confirm_payment_record(transaction_id, razorpay_payment_id=None, razorpay_signature=None, payment_method=None, razorpay_order_id=None, order_id=None):
    """Mark payment as Paid and update associated order & stock (listings + rescue_products)."""
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    try:
        conn = get_db()
        cursor = conn.cursor()
        payment = None
        if transaction_id:
            cursor.execute("SELECT * FROM payments WHERE transaction_id = ? OR razorpay_order_id = ? ORDER BY id DESC LIMIT 1", (transaction_id, transaction_id))
            payment = cursor.fetchone()
        if not payment and razorpay_order_id:
            cursor.execute("SELECT * FROM payments WHERE razorpay_order_id = ? ORDER BY id DESC LIMIT 1", (razorpay_order_id,))
            payment = cursor.fetchone()
        if not payment and order_id:
            cursor.execute("SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1", (order_id,))
            payment = cursor.fetchone()
        if not payment:
            conn.close()
            return False, "Payment record not found"
        
        # Idempotency check: if already paid, return success without double decrementing stock
        if payment['payment_status'] == 'Paid':
            conn.close()
            return True, payment['transaction_id']

        method = payment_method or payment['payment_method']
        cursor.execute('''
            UPDATE payments
            SET payment_status = 'Paid',
                razorpay_order_id = COALESCE(?, razorpay_order_id),
                razorpay_payment_id = COALESCE(?, razorpay_payment_id),
                razorpay_signature = COALESCE(?, razorpay_signature),
                payment_method = ?,
                updated_at = ?
            WHERE id = ?
        ''', (razorpay_order_id, razorpay_payment_id, razorpay_signature, method, now_str, payment['id']))

        # Update order status to Accepted
        cursor.execute('''
            UPDATE enquiries
            SET payment_status = 'Paid',
                payment_method = ?,
                status = 'Accepted',
                updated_at = ?
            WHERE id = ?
        ''', (method, now_str, payment['order_id']))

        # Deduct stock from listing
        cursor.execute("SELECT requested_quantity FROM enquiries WHERE id = ?", (payment['order_id'],))
        enq = cursor.fetchone()
        qty = enq['requested_quantity'] if enq else 0

        cursor.execute("SELECT quantity, reserved_quantity FROM listings WHERE id = ?", (payment['listing_id'],))
        listing = cursor.fetchone()
        if listing:
            new_qty = max(0.0, float(listing['quantity']) - float(qty))
            new_res = max(0.0, float(listing['reserved_quantity'] or 0) - float(qty))
            new_status = 'Sold' if new_qty <= 0 else 'Available'
            cursor.execute('''
                UPDATE listings
                SET quantity = ?,
                    reserved_quantity = ?,
                    status = ?,
                    rescued_from_waste = CASE WHEN ? <= 0 THEN 1 ELSE rescued_from_waste END,
                    updated_at = ?
                WHERE id = ?
            ''', (new_qty, new_res, new_status, new_qty, now_str, payment['listing_id']))

            # Sync linked rescue_products stock if present
            try:
                rp_status = 'Sold' if new_qty <= 0 else 'Available'
                cursor.execute('''
                    UPDATE rescue_products
                    SET quantity = ?,
                        status = ?,
                        updated_at = ?
                    WHERE listing_id = ?
                ''', (new_qty, rp_status, now_str, payment['listing_id']))
            except Exception:
                pass

        conn.commit()
        conn.close()
        return True, payment['transaction_id']
    except Exception as e:
        return False, str(e)

def mark_payment_failed(transaction_id=None, razorpay_order_id=None, order_id=None, reason=None):
    """Record a failed Razorpay payment attempt in the payments table."""
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    try:
        conn = get_db()
        cursor = conn.cursor()
        payment = None
        if transaction_id:
            cursor.execute("SELECT * FROM payments WHERE transaction_id = ? OR razorpay_order_id = ? ORDER BY id DESC LIMIT 1", (transaction_id, transaction_id))
            payment = cursor.fetchone()
        if not payment and razorpay_order_id:
            cursor.execute("SELECT * FROM payments WHERE razorpay_order_id = ? ORDER BY id DESC LIMIT 1", (razorpay_order_id,))
            payment = cursor.fetchone()
        if not payment and order_id:
            cursor.execute("SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1", (order_id,))
            payment = cursor.fetchone()
        if not payment:
            conn.close()
            return False, "Payment record not found"

        # Never downgrade an already Paid transaction
        if payment['payment_status'] == 'Paid':
            conn.close()
            return True, payment['transaction_id']

        cursor.execute('''
            UPDATE payments
            SET payment_status = 'Failed',
                refund_reason = COALESCE(?, refund_reason),
                updated_at = ?
            WHERE id = ?
        ''', (reason, now_str, payment['id']))
        conn.commit()
        conn.close()
        return True, payment['transaction_id']
    except Exception as e:
        return False, str(e)

def ensure_listing_for_rescue_product(product_id):
    """
    Ensure a rescue_products item has a valid linked listing_id in the listings table
    so buyers can always complete Razorpay / COD checkout for any Rescue Market item.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM rescue_products WHERE id = ?", (product_id,))
        rp = cursor.fetchone()
        if not rp:
            conn.close()
            return None

        if rp['listing_id']:
            cursor.execute("SELECT id FROM listings WHERE id = ?", (rp['listing_id'],))
            if cursor.fetchone():
                conn.close()
                return rp['listing_id']

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        # Normalize category to match listings constraints
        cat_raw = (rp['category'] or 'Vegetables').strip()
        allowed_cats = ('Vegetables', 'Fruits', 'Grains', 'Dairy', 'Spices', 'Pulses', 'Other')
        cat = cat_raw if cat_raw in allowed_cats else 'Other'

        cursor.execute("""
            INSERT INTO listings (
                farmer_id, crop_name, category, quantity, unit, price_per_unit,
                original_price, discount_percent, harvest_date, village_town,
                district, state, pin_code, farmer_name, farmer_phone, photo,
                description, quality_grade, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, ?, 'Tamil Nadu', ?, ?, ?, ?, ?, ?, 'Available', ?, ?)
        """, (
            rp['farmer_id'], rp['product_name'], cat, float(rp['quantity'] or 50),
            float(rp['rescue_price'] or 25), float(rp['original_price'] or rp['rescue_price'] or 35),
            float(rp['discount_percent'] or 20), rp['harvest_date'] or datetime.now().strftime('%Y-%m-%d'),
            rp['farm_location'] or rp['district'] or 'Farmgate',
            rp['district'] or 'Coimbatore', rp['pin_code'] or '641001',
            rp['farmer_name'] or 'Verified Farmer', rp['farmer_phone'] or '9876543210',
            rp['photo'], rp['description'] or f"Fresh rescue produce: {rp['product_name']}",
            rp['quality_grade'] or 'Grade A', now_str, now_str
        ))
        new_listing_id = cursor.lastrowid
        cursor.execute("UPDATE rescue_products SET listing_id = ?, updated_at = ? WHERE id = ?", (new_listing_id, now_str, product_id))
        conn.commit()
        conn.close()
        return new_listing_id
    except Exception as e:
        print(f"[DB] ensure_listing_for_rescue_product error: {e}")
        try:
            conn.close()
        except Exception:
            pass
        return None

def confirm_cod_order(order_id, delivery_charges=0):
    """Confirm a Cash on Delivery order: marks COD Pending, updates stock, creates payment record."""
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM enquiries WHERE id = ?", (order_id,))
        order = cursor.fetchone()
        if not order:
            conn.close()
            return False, "Order not found"
        
        cursor.execute("SELECT * FROM listings WHERE id = ?", (order['listing_id'],))
        listing = cursor.fetchone()
        if not listing:
            conn.close()
            return False, "Listing not found"

        subtotal = float(order['total_price'] or (order['requested_quantity'] * order['offered_price']))
        total_amount = subtotal + float(delivery_charges)
        txn_id = f"COD-FFR-{int(time.time())}-{uuid.uuid4().hex[:6].upper()}"

        cursor.execute('''
            INSERT INTO payments (
                order_id, listing_id, buyer_id, farmer_id, transaction_id,
                payment_method, amount, subtotal, delivery_charges,
                payment_status, payout_status
            ) VALUES (?, ?, ?, ?, ?, 'COD', ?, ?, ?, 'COD Pending', 'Unsettled')
        ''', (order['id'], listing['id'], order['buyer_id'], listing['farmer_id'], txn_id, total_amount, subtotal, delivery_charges))

        cursor.execute('''
            UPDATE enquiries
            SET payment_status = 'COD Pending',
                payment_method = 'COD',
                status = 'Accepted',
                delivery_charges = ?,
                updated_at = ?
            WHERE id = ?
        ''', (delivery_charges, now_str, order['id']))

        # Deduct / reserve stock
        qty = float(order['requested_quantity'])
        new_qty = max(0.0, float(listing['quantity']) - qty)
        new_status = 'Sold' if new_qty <= 0 else 'Available'
        cursor.execute('''
            UPDATE listings
            SET quantity = ?,
                status = ?,
                updated_at = ?
            WHERE id = ?
        ''', (new_qty, new_status, now_str, listing['id']))

        conn.commit()
        conn.close()
        return True, txn_id
    except Exception as e:
        return False, str(e)

def request_payment_refund(payment_id, buyer_id, reason):
    """Buyer submits a refund request for an eligible transaction."""
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM payments WHERE id = ? AND buyer_id = ?", (payment_id, buyer_id))
        payment = cursor.fetchone()
        if not payment:
            conn.close()
            return False, "Payment record not found"
        if payment['payment_status'] != 'Paid':
            conn.close()
            return False, "Only completed paid orders are eligible for refunds"
        if payment['refund_status'] in ('Requested', 'Approved', 'Processed'):
            conn.close()
            return False, "Refund has already been requested or processed"

        cursor.execute('''
            UPDATE payments
            SET refund_status = 'Requested',
                refund_reason = ?,
                updated_at = ?
            WHERE id = ?
        ''', (reason, now_str, payment_id))
        conn.commit()
        conn.close()
        return True, "Refund request submitted for administrator review"
    except Exception as e:
        return False, str(e)

def process_admin_refund(payment_id, decision, notes=None):
    """Admin approves or rejects refund."""
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM payments WHERE id = ?", (payment_id,))
        payment = cursor.fetchone()
        if not payment:
            conn.close()
            return False, "Payment not found"

        if decision == 'Approved':
            ref_tx = f"REF-FFR-{int(time.time())}-{uuid.uuid4().hex[:6].upper()}"
            cursor.execute('''
                UPDATE payments
                SET refund_status = 'Processed',
                    payment_status = 'Refunded',
                    refund_amount = amount,
                    refund_tx_id = ?,
                    updated_at = ?
                WHERE id = ?
            ''', (ref_tx, now_str, payment_id))
            # Restore stock if order was cancelled
            cursor.execute("SELECT listing_id, requested_quantity FROM enquiries WHERE id = ?", (payment['order_id'],))
            enq = cursor.fetchone()
            if enq:
                cursor.execute('''
                    UPDATE listings
                    SET quantity = quantity + ?,
                        status = 'Available',
                        updated_at = ?
                    WHERE id = ?
                ''', (enq['requested_quantity'], now_str, enq['listing_id']))
                cursor.execute("UPDATE enquiries SET status = 'Cancelled', cancelled_reason = 'Refunded by Admin' WHERE id = ?", (payment['order_id'],))
        else:
            cursor.execute('''
                UPDATE payments
                SET refund_status = 'Rejected',
                    updated_at = ?
                WHERE id = ?
            ''', (now_str, payment_id))

        conn.commit()
        conn.close()
        return True, f"Refund {decision.lower()} successfully"
    except Exception as e:
        return False, str(e)

def get_buyer_payments(buyer_id):
    """Get all payments for buyer with order details."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT p.*, e.requested_quantity, e.status AS order_status,
                   l.crop_name, l.unit, l.photo, u.name AS farmer_name, u.phone AS farmer_phone
            FROM payments p
            JOIN enquiries e ON p.order_id = e.id
            JOIN listings l ON p.listing_id = l.id
            JOIN users u ON p.farmer_id = u.id
            WHERE p.buyer_id = ?
            ORDER BY p.created_at DESC
        ''', (buyer_id,))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

def get_farmer_payments(farmer_id):
    """Get payment transaction history and earnings summary for farmer."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT p.*, e.requested_quantity, e.status AS order_status,
                   l.crop_name, l.unit, u.name AS buyer_name, u.phone AS buyer_phone
            FROM payments p
            JOIN enquiries e ON p.order_id = e.id
            JOIN listings l ON p.listing_id = l.id
            JOIN users u ON p.buyer_id = u.id
            WHERE p.farmer_id = ?
            ORDER BY p.created_at DESC
        ''', (farmer_id,))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

def get_admin_payments(limit=100):
    """Get all transactions for Admin control center."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT p.*, l.crop_name,
                   b.name AS buyer_name, b.email AS buyer_email,
                   f.name AS farmer_name, f.email AS farmer_email
            FROM payments p
            JOIN listings l ON p.listing_id = l.id
            JOIN users b ON p.buyer_id = b.id
            JOIN users f ON p.farmer_id = f.id
            ORDER BY p.created_at DESC
            LIMIT ?
        ''', (limit,))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

def get_payment_by_order_id(order_id):
    """Retrieve payment record for an order."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT p.*, l.crop_name, l.unit, l.price_per_unit, l.photo, l.village_town, l.district,
                   b.name AS buyer_name, b.phone AS buyer_phone, b.email AS buyer_email,
                   f.name AS farmer_name, f.phone AS farmer_phone, f.email AS farmer_email,
                   e.requested_quantity, e.status AS order_status, e.delivery_address, e.delivery_preference,
                   e.created_at AS order_created_at
            FROM payments p
            JOIN listings l ON p.listing_id = l.id
            JOIN users b ON p.buyer_id = b.id
            JOIN users f ON p.farmer_id = f.id
            JOIN enquiries e ON p.order_id = e.id
            WHERE p.order_id = ?
            ORDER BY p.id DESC LIMIT 1
        ''', (order_id,))
        row = cursor.fetchone()
        conn.close()
        return row
    except Exception:
        return None

# ==========================================
# Real-Time Stock Availability
# ==========================================

def get_available_stock(listing_id):
    """Return available quantity (quantity - reserved_quantity)."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT quantity, reserved_quantity, status FROM listings WHERE id = ?", (listing_id,))
        row = cursor.fetchone()
        conn.close()
        if not row or row['status'] != 'Available':
            return 0.0
        avail = max(0.0, float(row['quantity']) - float(row['reserved_quantity'] or 0))
        return avail
    except Exception:
        return 0.0

def reserve_listing_stock(listing_id, requested_qty):
    """Safely reserve stock for pending checkout."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT quantity, reserved_quantity FROM listings WHERE id = ?", (listing_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return False, "Produce not found"
        avail = float(row['quantity']) - float(row['reserved_quantity'] or 0)
        if requested_qty > avail:
            conn.close()
            return False, f"Only {avail:.1f} kg available in stock"
        cursor.execute('''
            UPDATE listings
            SET reserved_quantity = COALESCE(reserved_quantity, 0) + ?
            WHERE id = ?
        ''', (requested_qty, listing_id))
        conn.commit()
        conn.close()
        return True, "Stock reserved"
    except Exception as e:
        return False, str(e)

# ==========================================
# Live Market Prices & Trends
# ==========================================

def get_market_prices(crop_name=None, district=None, limit=30):
    """Fetch live agricultural market benchmark rates in Tamil Nadu."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = "SELECT * FROM market_prices WHERE 1=1"
        params = []
        if crop_name:
            query += " AND crop_name LIKE ?"
            params.append(f"%{crop_name}%")
        if district:
            query += " AND district = ?"
            params.append(district)
        query += " ORDER BY price_date DESC, crop_name ASC LIMIT ?"
        params.append(limit)
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

def get_crop_benchmark_price(crop_name, district=None):
    """Find closest benchmark price for a crop."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        base = crop_name.split()[0].replace(',', '').strip()
        if district:
            cursor.execute('''
                SELECT * FROM market_prices
                WHERE crop_name LIKE ? AND district = ?
                ORDER BY price_date DESC LIMIT 1
            ''', (f"%{base}%", district))
            row = cursor.fetchone()
            if row:
                conn.close()
                return row
        cursor.execute('''
            SELECT * FROM market_prices
            WHERE crop_name LIKE ?
            ORDER BY price_date DESC LIMIT 1
        ''', (f"%{base}%",))
        row = cursor.fetchone()
        conn.close()
        return row
    except Exception:
        return None

# ==========================================
# Farmer-Buyer Live Chat & Messaging
# ==========================================

def save_chat_message(sender_id, receiver_id, message, order_id=None, listing_id=None,
                      image_filename=None, offer_price=None, offer_quantity=None):
    """Store real-time chat message between buyer and farmer."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO chat_messages (
                sender_id, receiver_id, order_id, listing_id,
                message, image_filename, offer_price, offer_quantity,
                offer_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            sender_id, receiver_id, order_id, listing_id,
            message, image_filename, offer_price, offer_quantity,
            'Pending' if offer_price else 'None'
        ))
        msg_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return {'success': True, 'message_id': msg_id}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def get_conversation_messages(user_1_id, user_2_id, order_id=None, limit=60):
    """Fetch chronological message exchange between two users."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = '''
            SELECT cm.*,
                   s.name AS sender_name, s.role AS sender_role,
                   r.name AS receiver_name, r.role AS receiver_role
            FROM chat_messages cm
            JOIN users s ON cm.sender_id = s.id
            JOIN users r ON cm.receiver_id = r.id
            WHERE ((cm.sender_id = ? AND cm.receiver_id = ?)
                OR (cm.sender_id = ? AND cm.receiver_id = ?))
        '''
        params = [user_1_id, user_2_id, user_2_id, user_1_id]
        if order_id:
            query += " AND (cm.order_id = ? OR cm.order_id IS NULL)"
            params.append(order_id)
        query += " ORDER BY cm.created_at ASC LIMIT ?"
        params.append(limit)
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()

        cursor.execute('''
            UPDATE chat_messages SET is_read = 1
            WHERE sender_id = ? AND receiver_id = ? AND is_read = 0
        ''', (user_2_id, user_1_id))
        conn.commit()
        conn.close()
        return rows
    except Exception:
        return []

def get_user_chat_threads(user_id):
    """Retrieve all active conversations for a user."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute('''
            SELECT 
                CASE WHEN cm.sender_id = ? THEN cm.receiver_id ELSE cm.sender_id END AS other_user_id,
                u.name AS other_user_name, u.role AS other_user_role, u.phone AS other_user_phone,
                cm.message AS last_message, cm.created_at AS last_message_at,
                cm.order_id,
                SUM(CASE WHEN cm.receiver_id = ? AND cm.is_read = 0 THEN 1 ELSE 0 END) AS unread_count
            FROM chat_messages cm
            JOIN users u ON u.id = (CASE WHEN cm.sender_id = ? THEN cm.receiver_id ELSE cm.sender_id END)
            WHERE cm.sender_id = ? OR cm.receiver_id = ?
            GROUP BY other_user_id
            ORDER BY last_message_at DESC
        ''', (user_id, user_id, user_id, user_id, user_id))
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

# ==========================================
# Agro-Climatic Weather Alerts
# ==========================================

def get_weather_alerts(district=None):
    """Fetch active agro-climatic advisories."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        if district:
            cursor.execute("SELECT * FROM weather_alerts WHERE district = ? ORDER BY id DESC", (district,))
            rows = cursor.fetchall()
            if rows:
                conn.close()
                return rows
        cursor.execute("SELECT * FROM weather_alerts ORDER BY id DESC")
        rows = cursor.fetchall()
        conn.close()
        return rows
    except Exception:
        return []

# ============================================================================
# SHARED RESCUE PRODUCTS MARKETPLACE & DIRECT MEET & SELL WORKFLOW MODULE
# ============================================================================

def create_rescue_product(farmer_id, product_name, category, quantity, original_price,
                          rescue_price, harvest_date, farm_location, district, pin_code,
                          description, quality_grade='Grade A', expiry_date=None,
                          photo=None, additional_photos=None, whatsapp_number=None):
    """
    Create a new shared rescue product in the database.
    Visible to BOTH Farmers and Buyers in real-time from the same table.
    Also synchronizes with listings table for platform-wide compatibility.
    """
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("SELECT id, name, phone, location, district, pin_code FROM users WHERE id = ?", (farmer_id,))
        farmer = cursor.fetchone()
        if not farmer:
            conn.close()
            return False, "Farmer account not found", None

        qty = float(quantity)
        orig_p = float(original_price)
        resc_p = float(rescue_price)
        if qty <= 0:
            conn.close()
            return False, "Quantity must be greater than 0 kg", None
        if resc_p <= 0:
            conn.close()
            return False, "Rescue price must be greater than 0", None

        discount_pct = round(((orig_p - resc_p) / orig_p) * 100, 1) if orig_p > 0 else 0
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        photos_json = json.dumps(additional_photos) if isinstance(additional_photos, list) else (additional_photos or '[]')
        loc = farm_location or farmer['location'] or 'Farmgate'
        dist = district or farmer['district'] or 'Tamil Nadu'
        pin = pin_code or farmer['pin_code'] or '641001'
        phone = farmer['phone'] or '9876543210'
        w_phone = whatsapp_number or phone

        # 1. Insert into listings table for platform interoperability
        cursor.execute("""
            INSERT INTO listings (
                farmer_id, crop_name, category, photo, quantity, unit,
                price_per_unit, original_price, harvest_date, estimated_freshness_date,
                village_town, district, pin_code, farmer_name, farmer_phone,
                whatsapp_number, description, quality_grade, urgency_level,
                status, rescued_from_waste, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Normal', 'Available', 0, ?, ?)
        """, (
            farmer_id, product_name, category, photo, qty,
            resc_p, orig_p, harvest_date, expiry_date,
            loc, dist, pin, farmer['name'], phone,
            w_phone, description, quality_grade, now_str, now_str
        ))
        listing_id = cursor.lastrowid

        # 2. Insert into rescue_products shared marketplace table
        cursor.execute("""
            INSERT INTO rescue_products (
                farmer_id, listing_id, product_name, category, photo, additional_photos,
                quantity, initial_quantity, unit, original_price, rescue_price,
                discount_percent, quality_grade, harvest_date, expiry_date,
                farm_location, district, pin_code, farmer_name, farmer_phone,
                whatsapp_number, description, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available', ?, ?)
        """, (
            farmer_id, listing_id, product_name, category, photo, photos_json,
            qty, qty, orig_p, resc_p, discount_pct, quality_grade, harvest_date,
            expiry_date, loc, dist, pin, farmer['name'], phone,
            w_phone, description, now_str, now_str
        ))
        product_id = cursor.lastrowid
        conn.commit()

        # Create activity log
        cursor.execute("""
            INSERT INTO activity_logs (action, details, user_email)
            VALUES (?, ?, ?)
        """, ('RESCUE_PRODUCT_ADDED', f"Added rescue product {product_name} ({qty} kg @ ₹{resc_p}/kg)", farmer['name']))
        conn.commit()
        conn.close()

        return True, "Rescue product published successfully to shared marketplace!", product_id
    except Exception as e:
        return False, str(e), None

def get_shared_rescue_products(filters=None, sort_by='recent'):
    """
    Retrieve active rescue products visible to BOTH Farmers and Buyers in real-time.
    Automatically filters out expired products.
    """
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()

        # Auto-update status for expired products
        cursor.execute("""
            UPDATE rescue_products 
            SET status = 'Expired', updated_at = CURRENT_TIMESTAMP
            WHERE expiry_date IS NOT NULL AND date(expiry_date) < date('now') AND status = 'Available'
        """)
        conn.commit()

        query = """
            SELECT rp.*, u.email as farmer_email, u.location as farmer_default_location,
                   COALESCE(u.is_verified_seller, 0) as is_verified_seller,
                   COALESCE(u.verification_status, 'Not Verified') as verification_status,
                   COALESCE(u.seller_rating, 0.0) as seller_rating,
                   COALESCE(u.total_reviews, 0) as total_reviews
            FROM rescue_products rp
            LEFT JOIN users u ON rp.farmer_id = u.id
            WHERE rp.status IN ('Available', 'Partially Reserved')
              AND rp.quantity > 0
              AND (rp.expiry_date IS NULL OR date(rp.expiry_date) >= date('now'))
        """
        params = []
        filters = filters or {}

        if filters.get('category') and filters['category'] != 'All':
            cat = str(filters['category']).strip()
            cat_l = cat.lower()
            if cat_l in ('fresh vegetables', 'vegetables'):
                query += " AND LOWER(rp.category) IN ('vegetables', 'leafy vegetables', 'fresh vegetables')"
            elif cat_l in ('fresh fruits', 'fruits'):
                query += " AND LOWER(rp.category) IN ('fruits', 'fresh fruits')"
            elif cat_l in ('other farm products', 'other products', 'other'):
                query += " AND LOWER(rp.category) IN ('grains', 'grains & pulses', 'other agricultural products', 'other farm products', 'leafy vegetables', 'spices & herbs', 'other')"
            elif cat_l in ('grains & pulses', 'grains'):
                query += " AND LOWER(rp.category) IN ('grains', 'grains & pulses')"
            else:
                query += " AND LOWER(rp.category) = ?"
                params.append(cat_l)

        if filters.get('district') and filters['district'] != 'All':
            dist_val = str(filters['district']).strip()
            d_low = dist_val.lower()
            alias_pats = {f"%{d_low}%"}
            if d_low in ('trichy', 'tiruchirappalli'):
                alias_pats.update({'%trichy%', '%tiruchirappalli%'})
            elif d_low in ('tiruppur', 'tirupur'):
                alias_pats.update({'%tiruppur%', '%tirupur%'})
            elif d_low in ('viluppuram', 'villupuram'):
                alias_pats.update({'%viluppuram%', '%villupuram%'})
            elif d_low in ('nilgiris', 'the nilgiris', 'ooty'):
                alias_pats.update({'%nilgiris%', '%ooty%'})
            elif d_low in ('thoothukudi', 'tuticorin'):
                alias_pats.update({'%thoothukudi%', '%tuticorin%'})
            elif d_low in ('kanyakumari', 'nagercoil'):
                alias_pats.update({'%kanyakumari%', '%nagercoil%'})
            or_clauses = " OR ".join(["LOWER(rp.district) LIKE ? OR LOWER(rp.farm_location) LIKE ?" for _ in alias_pats])
            query += f" AND ({or_clauses})"
            for pat in alias_pats:
                params.extend([pat, pat])

        if filters.get('quality_grade') and filters['quality_grade'] != 'All':
            query += " AND rp.quality_grade = ?"
            params.append(filters['quality_grade'])

        min_p = None
        max_p = None
        if filters.get('min_price') not in (None, ''):
            try:
                min_p = float(filters['min_price'])
            except (ValueError, TypeError):
                pass
        if filters.get('max_price') not in (None, ''):
            try:
                max_p = float(filters['max_price'])
            except (ValueError, TypeError):
                pass
        if min_p is not None and max_p is not None and min_p > max_p:
            min_p, max_p = max_p, min_p
        if min_p is not None:
            query += " AND rp.rescue_price >= ?"
            params.append(min_p)
        if max_p is not None:
            query += " AND rp.rescue_price <= ?"
            params.append(max_p)

        min_q = None
        max_q = None
        if filters.get('min_qty') not in (None, ''):
            try:
                min_q = float(filters['min_qty'])
            except (ValueError, TypeError):
                pass
        if filters.get('max_qty') not in (None, ''):
            try:
                max_q = float(filters['max_qty'])
            except (ValueError, TypeError):
                pass
        if min_q is not None and max_q is not None and min_q > max_q:
            min_q, max_q = max_q, min_q
        if min_q is not None:
            query += " AND rp.quantity >= ?"
            params.append(min_q)
        if max_q is not None:
            query += " AND rp.quantity <= ?"
            params.append(max_q)

        if filters.get('search_q'):
            q_pat = f"%{filters['search_q'].strip()}%"
            query += " AND (rp.product_name LIKE ? OR rp.description LIKE ? OR rp.farmer_name LIKE ? OR rp.farm_location LIKE ? OR rp.district LIKE ? OR rp.category LIKE ?)"
            params.extend([q_pat, q_pat, q_pat, q_pat, q_pat, q_pat])

        if filters.get('only_available') in (True, 'true', '1', 'on', 1):
            query += " AND rp.status = 'Available' AND rp.quantity > 0"

        # Sorting
        if sort_by == 'lowest_price':
            query += " ORDER BY rp.rescue_price ASC, rp.created_at DESC"
        elif sort_by == 'highest_price':
            query += " ORDER BY rp.rescue_price DESC, rp.created_at DESC"
        elif sort_by == 'highest_qty':
            query += " ORDER BY rp.quantity DESC, rp.created_at DESC"
        elif sort_by == 'discount':
            query += " ORDER BY rp.discount_percent DESC, rp.created_at DESC"
        else: # recent
            query += " ORDER BY rp.created_at DESC, rp.id DESC"

        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()
        conn.close()

        products = []
        for r in rows:
            p_dict = dict(r)
            # Parse additional photos
            try:
                p_dict['photos_list'] = json.loads(p_dict.get('additional_photos') or '[]')
            except Exception:
                p_dict['photos_list'] = []
            products.append(p_dict)
        return products
    except Exception as e:
        print(f"Error fetching shared rescue products: {e}")
        return []

def get_rescue_product_by_id(product_id):
    """Retrieve full details of a single rescue product with farmer info."""
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT rp.*, u.email as farmer_email, u.phone as farmer_user_phone,
                   u.location as farmer_base_location, u.created_at as farmer_joined_at,
                   COALESCE(u.is_verified_seller, 0) as is_verified_seller,
                   COALESCE(u.verification_status, 'Not Verified') as verification_status,
                   COALESCE(u.seller_rating, 0.0) as seller_rating,
                   COALESCE(u.total_reviews, 0) as total_reviews
            FROM rescue_products rp
            LEFT JOIN users u ON rp.farmer_id = u.id
            WHERE rp.id = ?
        """, (product_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        p_dict = dict(row)
        try:
            p_dict['photos_list'] = json.loads(p_dict.get('additional_photos') or '[]')
        except Exception:
            p_dict['photos_list'] = []
        return p_dict
    except Exception as e:
        print(f"Error fetching product {product_id}: {e}")
        return None

def get_farmer_rescue_products(farmer_id):
    """Retrieve all rescue products uploaded by a specific farmer."""
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM rescue_products 
            WHERE farmer_id = ? 
            ORDER BY created_at DESC, id DESC
        """, (farmer_id,))
        rows = cursor.fetchall()
        conn.close()

        result = []
        for r in rows:
            d = dict(r)
            try:
                d['photos_list'] = json.loads(d.get('additional_photos') or '[]')
            except Exception:
                d['photos_list'] = []
            result.append(d)
        return result
    except Exception:
        return []

def update_rescue_product(product_id, farmer_id, data):
    """Farmer updates their rescue product details."""
    import json
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM rescue_products WHERE id = ? AND farmer_id = ?", (product_id, farmer_id))
        existing = cursor.fetchone()
        if not existing:
            conn.close()
            return False, "Product not found or unauthorized"

        orig_p = float(data.get('original_price', existing['original_price']))
        resc_p = float(data.get('rescue_price', existing['rescue_price']))
        qty = float(data.get('quantity', existing['quantity']))
        discount_pct = round(((orig_p - resc_p) / orig_p) * 100, 1) if orig_p > 0 else 0
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        photos_json = existing['additional_photos']
        if 'additional_photos' in data:
            if isinstance(data['additional_photos'], list):
                photos_json = json.dumps(data['additional_photos'])
            else:
                photos_json = data['additional_photos']

        cursor.execute("""
            UPDATE rescue_products
            SET product_name = ?,
                category = ?,
                quantity = ?,
                original_price = ?,
                rescue_price = ?,
                discount_percent = ?,
                quality_grade = ?,
                harvest_date = ?,
                expiry_date = ?,
                farm_location = ?,
                district = ?,
                description = ?,
                status = ?,
                photo = COALESCE(?, photo),
                additional_photos = ?,
                updated_at = ?
            WHERE id = ? AND farmer_id = ?
        """, (
            data.get('product_name', existing['product_name']),
            data.get('category', existing['category']),
            qty, orig_p, resc_p, discount_pct,
            data.get('quality_grade', existing['quality_grade']),
            data.get('harvest_date', existing['harvest_date']),
            data.get('expiry_date', existing['expiry_date']),
            data.get('farm_location', existing['farm_location']),
            data.get('district', existing['district']),
            data.get('description', existing['description']),
            data.get('status', existing['status']),
            data.get('photo'),
            photos_json,
            now_str,
            product_id, farmer_id
        ))

        # Sync listings table
        if existing['listing_id']:
            cursor.execute("""
                UPDATE listings
                SET crop_name = ?, category = ?, quantity = ?,
                    price_per_unit = ?, original_price = ?,
                    harvest_date = ?, estimated_freshness_date = ?,
                    village_town = ?, district = ?, description = ?,
                    quality_grade = ?, photo = COALESCE(?, photo),
                    status = CASE WHEN ? = 'Sold' THEN 'Sold' ELSE 'Available' END,
                    updated_at = ?
                WHERE id = ?
            """, (
                data.get('product_name', existing['product_name']),
                data.get('category', existing['category']),
                qty, resc_p, orig_p,
                data.get('harvest_date', existing['harvest_date']),
                data.get('expiry_date', existing['expiry_date']),
                data.get('farm_location', existing['farm_location']),
                data.get('district', existing['district']),
                data.get('description', existing['description']),
                data.get('quality_grade', existing['quality_grade']),
                data.get('photo'),
                data.get('status', existing['status']),
                now_str,
                existing['listing_id']
            ))

        conn.commit()
        conn.close()
        return True, "Product updated successfully"
    except Exception as e:
        return False, str(e)

def delete_rescue_product(product_id, farmer_id):
    """Farmer deletes or marks product as Removed."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT listing_id FROM rescue_products WHERE id = ? AND farmer_id = ?", (product_id, farmer_id))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return False, "Product not found or unauthorized"

        cursor.execute("UPDATE rescue_products SET status = 'Removed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", (product_id,))
        if row['listing_id']:
            cursor.execute("UPDATE listings SET status = 'Inactive', updated_at = CURRENT_TIMESTAMP WHERE id = ?", (row['listing_id'],))
        conn.commit()
        conn.close()
        return True, "Product removed from marketplace"
    except Exception as e:
        return False, str(e)

# ----------------------------------------------------------------------------
# DIRECT MEET & SELL: MEETINGS, INSPECTION, NEGOTIATION, SALE, RECEIPT
# ----------------------------------------------------------------------------

def create_direct_meeting(buyer_id, product_id, required_quantity, proposed_date, proposed_time,
                          meeting_location, buyer_notes=None):
    """
    Buyer schedules a direct face-to-face farmgate meeting with the farmer.
    Generates unique meeting code MTG-2026-XXXX and notifies the farmer.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()

        # Buyer info
        cursor.execute("SELECT id, name, phone, email, location FROM users WHERE id = ?", (buyer_id,))
        buyer = cursor.fetchone()
        if not buyer:
            conn.close()
            return False, "Buyer account not found", None

        # Product info
        cursor.execute("""
            SELECT rp.*, u.name as farmer_name, u.phone as farmer_phone
            FROM rescue_products rp
            JOIN users u ON rp.farmer_id = u.id
            WHERE rp.id = ?
        """, (product_id,))
        prod = cursor.fetchone()
        if not prod:
            conn.close()
            return False, "Produce item not found", None

        req_qty = float(required_quantity)
        if req_qty <= 0:
            conn.close()
            return False, "Requested quantity must be greater than 0 kg", None

        if req_qty > float(prod['quantity']):
            conn.close()
            return False, f"Requested quantity ({req_qty} kg) exceeds available stock ({prod['quantity']} kg)", None

        meeting_code = f"MTG-2026-{uuid.uuid4().hex[:6].upper()}"
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        loc = meeting_location or prod['farm_location'] or 'Farmer Farmgate'

        cursor.execute("""
            INSERT INTO direct_meetings (
                meeting_code, listing_id, rescue_product_id, farmer_id, buyer_id,
                buyer_name, buyer_phone, farmer_name, farmer_phone, product_name,
                required_quantity, proposed_date, proposed_time, meeting_location,
                buyer_notes, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)
        """, (
            meeting_code, prod['listing_id'], prod['id'], prod['farmer_id'], buyer_id,
            buyer['name'], buyer['phone'], prod['farmer_name'], prod['farmer_phone'],
            prod['product_name'], req_qty, proposed_date, proposed_time, loc,
            buyer_notes, now_str, now_str
        ))
        meeting_id = cursor.lastrowid
        conn.commit()

        # Send in-app notification to the farmer
        notif_msg = f"Buyer {buyer['name']} requested a direct meeting on {proposed_date} at {proposed_time} to inspect {req_qty} kg of {prod['product_name']}."
        create_notification(
            prod['farmer_id'],
            f"Direct Meeting Request: {prod['product_name']} 🤝",
            notif_msg,
            notif_type='order',
            link=f"/meeting/{meeting_id}"
        )
        conn.close()

        return True, "Direct meeting request sent to farmer!", {
            'id': meeting_id,
            'meeting_code': meeting_code,
            'farmer_name': prod['farmer_name'],
            'product_name': prod['product_name'],
            'status': 'Pending'
        }
    except Exception as e:
        return False, str(e), None

def get_meeting_by_id(meeting_id):
    """Fetch complete meeting record with inspection, negotiation, and sale status."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT dm.*, 
                   rp.photo as product_photo, rp.rescue_price as original_rescue_price,
                   rp.original_price as market_original_price, rp.quantity as current_stock_qty,
                   f.email as farmer_email, f.location as farmer_address,
                   b.email as buyer_email, b.location as buyer_address
            FROM direct_meetings dm
            LEFT JOIN rescue_products rp ON dm.rescue_product_id = rp.id
            JOIN users f ON dm.farmer_id = f.id
            JOIN users b ON dm.buyer_id = b.id
            WHERE dm.id = ?
        """, (meeting_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return None
        meeting = dict(row)

        # Inspection details
        cursor.execute("SELECT * FROM direct_inspections WHERE meeting_id = ? ORDER BY id DESC LIMIT 1", (meeting_id,))
        insp = cursor.fetchone()
        meeting['inspection'] = dict(insp) if insp else None

        # Negotiation details
        cursor.execute("SELECT * FROM direct_negotiations WHERE meeting_id = ? ORDER BY id DESC LIMIT 1", (meeting_id,))
        nego = cursor.fetchone()
        meeting['negotiation'] = dict(nego) if nego else None

        # Direct sale details
        cursor.execute("SELECT * FROM direct_sales WHERE meeting_id = ? ORDER BY id DESC LIMIT 1", (meeting_id,))
        sale = cursor.fetchone()
        meeting['sale'] = dict(sale) if sale else None

        # Reschedule history
        cursor.execute("SELECT * FROM meeting_reschedule_requests WHERE meeting_id = ? ORDER BY id DESC", (meeting_id,))
        meeting['reschedule_history'] = [dict(r) for r in cursor.fetchall()]
        meeting['latest_reschedule'] = meeting['reschedule_history'][0] if meeting['reschedule_history'] else None

        conn.close()
        return meeting
    except Exception as e:
        print(f"Error fetching meeting {meeting_id}: {e}")
        return None

def get_buyer_meetings(buyer_id, status_filter=None):
    """Retrieve all meetings for a buyer, optionally filtered by status, with seller verification and reschedule info."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = """
            SELECT dm.*, rp.photo as product_photo, rp.rescue_price,
                   COALESCE(f.is_verified_seller, 0) as is_verified_seller,
                   COALESCE(f.verification_status, 'Not Verified') as verification_status,
                   COALESCE(f.seller_rating, 0.0) as seller_rating,
                   COALESCE(f.total_reviews, 0) as total_reviews,
                   (SELECT r.id FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as latest_reschedule_id,
                   (SELECT r.status FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as latest_reschedule_status,
                   (SELECT r.proposed_date FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as proposed_reschedule_date,
                   (SELECT r.proposed_time FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as proposed_reschedule_time,
                   (SELECT r.reason FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as proposed_reschedule_reason,
                   (SELECT r.requested_by FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as reschedule_requested_by
            FROM direct_meetings dm
            LEFT JOIN rescue_products rp ON dm.rescue_product_id = rp.id
            JOIN users f ON dm.farmer_id = f.id
            WHERE dm.buyer_id = ?
        """
        params = [buyer_id]
        if status_filter and status_filter != 'all':
            query += " AND dm.status = ?"
            params.append(status_filter.capitalize())

        query += " ORDER BY dm.created_at DESC, dm.id DESC"
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error in get_buyer_meetings: {e}")
        return []

def get_farmer_meetings(farmer_id, status_filter=None):
    """Retrieve all meetings for a farmer, optionally filtered by status, with reschedule proposals."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = """
            SELECT dm.*, rp.photo as product_photo, rp.rescue_price,
                   (SELECT r.id FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as latest_reschedule_id,
                   (SELECT r.status FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as latest_reschedule_status,
                   (SELECT r.proposed_date FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as proposed_reschedule_date,
                   (SELECT r.proposed_time FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as proposed_reschedule_time,
                   (SELECT r.reason FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as proposed_reschedule_reason,
                   (SELECT r.requested_by FROM meeting_reschedule_requests r WHERE r.meeting_id = dm.id ORDER BY r.id DESC LIMIT 1) as reschedule_requested_by
            FROM direct_meetings dm
            LEFT JOIN rescue_products rp ON dm.rescue_product_id = rp.id
            WHERE dm.farmer_id = ?
        """
        params = [farmer_id]
        if status_filter and status_filter != 'all':
            query += " AND dm.status = ?"
            params.append(status_filter.capitalize())

        query += " ORDER BY dm.created_at DESC, dm.id DESC"
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error in get_farmer_meetings: {e}")
        return []

def respond_direct_meeting(meeting_id, user_id, action, reschedule_data=None, notes=None):
    """
    Handle meeting response:
    - accept: confirms meeting
    - reject: farmer rejects
    - reschedule: farmer or buyer proposes alternative date/time/location
    - cancel: cancel meeting
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM direct_meetings WHERE id = ?", (meeting_id,))
        m = cursor.fetchone()
        if not m:
            conn.close()
            return False, "Meeting not found"

        is_farmer = (m['farmer_id'] == user_id)
        is_buyer = (m['buyer_id'] == user_id)
        if not (is_farmer or is_buyer):
            conn.close()
            return False, "Unauthorized: you are not a party in this meeting"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        action_lower = str(action or '').strip().lower()

        if action_lower in ('accept', 'confirmed'):
            cursor.execute("""
                UPDATE direct_meetings
                SET status = 'Confirmed',
                    farmer_notes = COALESCE(?, farmer_notes),
                    updated_at = ?
                WHERE id = ?
            """, (notes, now_str, meeting_id))
            conn.commit()
            conn.close()

            notify_user = m['buyer_id'] if is_farmer else m['farmer_id']
            actor_name = m['farmer_name'] if is_farmer else m['buyer_name']
            create_notification(
                notify_user,
                f"Meeting Confirmed! #{m['meeting_code']} ✅",
                f"{actor_name} confirmed the meeting on {m['proposed_date']} at {m['proposed_time']}. Location: {m['meeting_location']}.",
                notif_type='order',
                link=f"/meeting/{meeting_id}"
            )
            return True, "Meeting confirmed successfully!"

        elif action_lower in ('reject', 'rejected'):
            cursor.execute("""
                UPDATE direct_meetings
                SET status = 'Rejected',
                    cancellation_reason = ?,
                    updated_at = ?
                WHERE id = ?
            """, (notes or 'Declined by counterpart', now_str, meeting_id))
            conn.commit()
            conn.close()

            notify_user = m['buyer_id'] if is_farmer else m['farmer_id']
            create_notification(
                notify_user,
                f"Meeting Request Declined #{m['meeting_code']}",
                f"Meeting request for {m['product_name']} was declined. Note: {notes or 'No reason provided'}.",
                notif_type='info',
                link=f"/meeting/{meeting_id}"
            )
            return True, "Meeting request rejected"

        elif action == 'reschedule':
            r_data = reschedule_data or {}
            new_date = r_data.get('date', m['proposed_date'])
            new_time = r_data.get('time', m['proposed_time'])
            new_loc = r_data.get('location', m['meeting_location'])
            actor_label = 'Farmer' if is_farmer else 'Buyer'

            cursor.execute("""
                UPDATE direct_meetings
                SET status = 'Rescheduled',
                    proposed_date = ?,
                    proposed_time = ?,
                    meeting_location = ?,
                    rescheduled_date = ?,
                    rescheduled_time = ?,
                    rescheduled_location = ?,
                    rescheduled_by = ?,
                    farmer_notes = CASE WHEN ? = 'Farmer' THEN ? ELSE farmer_notes END,
                    buyer_notes = CASE WHEN ? = 'Buyer' THEN ? ELSE buyer_notes END,
                    updated_at = ?
                WHERE id = ?
            """, (
                new_date, new_time, new_loc,
                new_date, new_time, new_loc,
                actor_label, actor_label, notes, actor_label, notes,
                now_str, meeting_id
            ))
            conn.commit()
            conn.close()

            notify_user = m['buyer_id'] if is_farmer else m['farmer_id']
            create_notification(
                notify_user,
                f"Meeting Rescheduled #{m['meeting_code']} 📅",
                f"{actor_label} proposed new time: {new_date} at {new_time}. Location: {new_loc}.",
                notif_type='order',
                link=f"/meeting/{meeting_id}"
            )
            return True, "Alternative meeting details sent to counterpart"

        elif action == 'cancel':
            cursor.execute("""
                UPDATE direct_meetings
                SET status = 'Cancelled',
                    cancellation_reason = ?,
                    updated_at = ?
                WHERE id = ?
            """, (notes or 'Cancelled by user', now_str, meeting_id))
            conn.commit()
            conn.close()

            notify_user = m['buyer_id'] if is_farmer else m['farmer_id']
            create_notification(
                notify_user,
                f"Meeting Cancelled #{m['meeting_code']}",
                f"The meeting scheduled for {m['proposed_date']} has been cancelled.",
                notif_type='info',
                link=f"/meetings"
            )
            return True, "Meeting cancelled"

        conn.close()
        return False, "Unknown action"
    except Exception as e:
        return False, str(e)

def record_direct_inspection(meeting_id, inspector_id, freshness, quality, actual_weight,
                             available_qty, packaging, status, buyer_notes, farmer_notes=None):
    """
    Record in-person product inspection during the meeting.
    Inspection statuses: Inspection Pending, Inspection in Progress, Approved, Not Approved.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM direct_meetings WHERE id = ?", (meeting_id,))
        m = cursor.fetchone()
        if not m:
            conn.close()
            return False, "Meeting not found"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        # Check existing inspection
        cursor.execute("SELECT id FROM direct_inspections WHERE meeting_id = ?", (meeting_id,))
        exist = cursor.fetchone()

        if exist:
            cursor.execute("""
                UPDATE direct_inspections
                SET product_freshness = ?,
                    product_quality = ?,
                    actual_weight = ?,
                    available_quantity = ?,
                    packaging_condition = ?,
                    status = ?,
                    buyer_notes = COALESCE(?, buyer_notes),
                    farmer_notes = COALESCE(?, farmer_notes),
                    updated_at = ?
                WHERE id = ?
            """, (
                freshness, quality, float(actual_weight or 0), float(available_qty or 0),
                packaging, status, buyer_notes, farmer_notes, now_str, exist['id']
            ))
        else:
            cursor.execute("""
                INSERT INTO direct_inspections (
                    meeting_id, inspector_id, product_freshness, product_quality,
                    actual_weight, available_quantity, packaging_condition, status,
                    buyer_notes, farmer_notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                meeting_id, inspector_id, freshness, quality, float(actual_weight or 0),
                float(available_qty or 0), packaging, status, buyer_notes, farmer_notes,
                now_str, now_str
            ))

        conn.commit()
        conn.close()

        # Send notification to the farmer
        notif_msg = f"Buyer completed product inspection: Status is '{status}' ({quality}, Freshness: {freshness})."
        create_notification(
            m['farmer_id'],
            f"Product Inspection Recorded: {m['product_name']} 🔍",
            notif_msg,
            notif_type='order',
            link=f"/meeting/{meeting_id}"
        )
        return True, "Product inspection saved successfully"
    except Exception as e:
        return False, str(e)

def record_direct_negotiation(meeting_id, user_id, role, farmer_initial_price, buyer_proposed_price,
                              counter_price=None, counter_by=None, final_agreed_price=None,
                              final_quantity=None, notes=None):
    """
    Record or update face-to-face direct price and quantity negotiation.
    Both parties can propose terms and confirm agreement.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM direct_meetings WHERE id = ?", (meeting_id,))
        m = cursor.fetchone()
        if not m:
            conn.close()
            return False, "Meeting not found"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        f_init = float(farmer_initial_price)
        b_prop = float(buyer_proposed_price)
        c_price = float(counter_price) if counter_price else None
        f_agreed = float(final_agreed_price) if final_agreed_price else None
        f_qty = float(final_quantity) if final_quantity else float(m['required_quantity'])
        tot_amt = round(f_agreed * f_qty, 2) if f_agreed else round(b_prop * f_qty, 2)

        # Check existing negotiation
        cursor.execute("SELECT id, buyer_agreed, farmer_agreed FROM direct_negotiations WHERE meeting_id = ?", (meeting_id,))
        exist = cursor.fetchone()

        buyer_agreed = 1 if role == 'buyer' and final_agreed_price else (exist['buyer_agreed'] if exist else 0)
        farmer_agreed = 1 if role == 'farmer' and final_agreed_price else (exist['farmer_agreed'] if exist else 0)
        nego_status = 'Agreed' if (buyer_agreed == 1 and farmer_agreed == 1) else 'Negotiating'

        if exist:
            cursor.execute("""
                UPDATE direct_negotiations
                SET farmer_initial_price = ?,
                    buyer_proposed_price = ?,
                    counter_price = COALESCE(?, counter_price),
                    counter_by = COALESCE(?, counter_by),
                    final_agreed_price = COALESCE(?, final_agreed_price),
                    final_quantity = ?,
                    total_amount = ?,
                    buyer_agreed = ?,
                    farmer_agreed = ?,
                    status = ?,
                    notes = COALESCE(?, notes),
                    updated_at = ?
                WHERE id = ?
            """, (
                f_init, b_prop, c_price, counter_by, f_agreed, f_qty, tot_amt,
                buyer_agreed, farmer_agreed, nego_status, notes, now_str, exist['id']
            ))
        else:
            cursor.execute("""
                INSERT INTO direct_negotiations (
                    meeting_id, farmer_id, buyer_id, farmer_initial_price,
                    buyer_proposed_price, counter_price, counter_by, final_agreed_price,
                    final_quantity, total_amount, buyer_agreed, farmer_agreed,
                    status, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                meeting_id, m['farmer_id'], m['buyer_id'], f_init,
                b_prop, c_price, counter_by, f_agreed, f_qty, tot_amt,
                buyer_agreed, farmer_agreed, nego_status, notes, now_str, now_str
            ))

        conn.commit()
        conn.close()

        # Notify counterpart
        other_user = m['farmer_id'] if role == 'buyer' else m['buyer_id']
        msg_body = f"Negotiation update: Proposed ₹{final_agreed_price or counter_price or buyer_proposed_price}/kg for {f_qty} kg."
        if nego_status == 'Agreed':
            msg_body = f"Both parties agreed to final price: ₹{f_agreed}/kg for {f_qty} kg (Total: ₹{tot_amt}). You can now proceed to direct sale confirmation!"
        create_notification(
            other_user,
            f"Price Negotiation Update: {m['product_name']} 💬",
            msg_body,
            notif_type='order',
            link=f"/meeting/{meeting_id}"
        )
        return True, "Negotiation terms saved successfully"
    except Exception as e:
        return False, str(e)

def confirm_direct_negotiation_agreement(meeting_id, user_id, role):
    """Confirm agreement to negotiated price and quantity."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM direct_negotiations WHERE meeting_id = ?", (meeting_id,))
        nego = cursor.fetchone()
        if not nego:
            conn.close()
            return False, "No active negotiation terms found"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        b_agree = 1 if role == 'buyer' else nego['buyer_agreed']
        f_agree = 1 if role == 'farmer' else nego['farmer_agreed']
        new_status = 'Agreed' if (b_agree == 1 and f_agree == 1) else 'Negotiating'

        cursor.execute("""
            UPDATE direct_negotiations
            SET buyer_agreed = ?,
                farmer_agreed = ?,
                status = ?,
                updated_at = ?
            WHERE id = ?
        """, (b_agree, f_agree, new_status, now_str, nego['id']))
        cursor.execute("SELECT farmer_id, buyer_id, product_name FROM direct_meetings WHERE id = ?", (meeting_id,))
        m = cursor.fetchone()
        other_user = m['farmer_id'] if role == 'buyer' else m['buyer_id']
        conn.commit()
        conn.close()

        create_notification(
            other_user,
            f"Negotiation Confirmed! {m['product_name']} 🤝",
            f"Counterpart confirmed agreement to final terms. Status: {new_status}.",
            notif_type='order',
            link=f"/meeting/{meeting_id}"
        )
        return True, "Agreement recorded"
    except Exception as e:
        return False, str(e)

def initiate_or_update_direct_sale(meeting_id, user_id, role, payment_method,
                                    payment_reference=None, payment_notes=None):
    """
    Create or update direct sale record:
    - Generates unique DIR-2026-XXXX Sale ID and REC-2026-XXXX Receipt Number.
    - Sets initial confirmation flag for initiating user.
    - Supports Cash, UPI, Bank Transfer with payment references.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT dm.*, rp.rescue_price, rp.quantity as stock_qty
            FROM direct_meetings dm
            LEFT JOIN rescue_products rp ON dm.rescue_product_id = rp.id
            WHERE dm.id = ?
        """, (meeting_id,))
        m = cursor.fetchone()
        if not m:
            conn.close()
            return False, "Meeting not found", None

        # Fetch negotiation details for final price and quantity
        cursor.execute("SELECT * FROM direct_negotiations WHERE meeting_id = ?", (meeting_id,))
        nego = cursor.fetchone()

        final_price = float(nego['final_agreed_price']) if (nego and nego['final_agreed_price']) else float(m['rescue_price'] or 20.0)
        final_qty = float(nego['final_quantity']) if (nego and nego['final_quantity']) else float(m['required_quantity'])
        total_amt = round(final_price * final_qty, 2)

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        b_conf = 1 if role == 'buyer' else 0
        b_time = now_str if role == 'buyer' else None
        f_conf = 1 if role == 'farmer' else 0
        f_time = now_str if role == 'farmer' else None

        cursor.execute("SELECT * FROM direct_sales WHERE meeting_id = ?", (meeting_id,))
        exist = cursor.fetchone()

        if exist:
            sale_id = exist['id']
            cursor.execute("""
                UPDATE direct_sales
                SET payment_method = ?,
                    payment_reference = COALESCE(?, payment_reference),
                    payment_notes = COALESCE(?, payment_notes),
                    buyer_confirmed = CASE WHEN ? = 'buyer' THEN 1 ELSE buyer_confirmed END,
                    buyer_confirmed_at = CASE WHEN ? = 'buyer' THEN ? ELSE buyer_confirmed_at END,
                    farmer_confirmed = CASE WHEN ? = 'farmer' THEN 1 ELSE farmer_confirmed END,
                    farmer_confirmed_at = CASE WHEN ? = 'farmer' THEN ? ELSE farmer_confirmed_at END,
                    updated_at = ?
                WHERE id = ?
            """, (
                payment_method, payment_reference, payment_notes,
                role, role, now_str, role, role, now_str, now_str, sale_id
            ))
        else:
            sale_code = f"DIR-2026-{uuid.uuid4().hex[:6].upper()}"
            receipt_no = f"REC-2026-{uuid.uuid4().hex[:6].upper()}"
            cursor.execute("""
                INSERT INTO direct_sales (
                    sale_code, meeting_id, rescue_product_id, listing_id,
                    farmer_id, buyer_id, product_name, final_quantity,
                    agreed_price_per_kg, total_amount, meeting_date, sale_location,
                    payment_method, payment_reference, payment_notes,
                    buyer_confirmed, buyer_confirmed_at, farmer_confirmed, farmer_confirmed_at,
                    status, receipt_number, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Confirmation', ?, ?, ?)
            """, (
                sale_code, meeting_id, m['rescue_product_id'], m['listing_id'],
                m['farmer_id'], m['buyer_id'], m['product_name'], final_qty,
                final_price, total_amt, m['proposed_date'], m['meeting_location'],
                payment_method, payment_reference, payment_notes,
                b_conf, b_time, f_conf, f_time, receipt_no, now_str, now_str
            ))
            sale_id = cursor.lastrowid

        conn.commit()

        # Notify counterpart
        other_user = m['farmer_id'] if role == 'buyer' else m['buyer_id']
        create_notification(
            other_user,
            f"Direct Sale Confirmation Initiated: {m['product_name']} 🧾",
            f"Direct sale details recorded via {payment_method}. Total: ₹{total_amt}. Please review and confirm to complete.",
            notif_type='order',
            link=f"/meeting/{meeting_id}"
        )
        conn.close()

        # Check if both already confirmed
        return True, "Direct sale terms recorded", sale_id
    except Exception as e:
        return False, str(e), None

def confirm_direct_sale_step(sale_id, user_id, role, payment_verified=None, notes=None):
    """
    Finalize direct sale:
    - Both Buyer and Farmer must confirm.
    - Farmer acknowledges payment receipt (Cash / UPI / Bank Transfer).
    - Reduces available inventory in rescue_products and listings.
    - Prevents overselling using atomic transactions.
    - Updates rescued produce quantity in analytics.
    - Finalizes sale status to 'Completed'.
    - Generates sale receipt.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM direct_sales WHERE id = ?", (sale_id,))
        sale = cursor.fetchone()
        if not sale:
            conn.close()
            return False, "Sale record not found"

        if sale['status'] == 'Completed':
            conn.close()
            return True, "Sale is already completed and finalized"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        # Update confirmations
        b_conf = 1 if (role == 'buyer' or sale['buyer_confirmed'] == 1) else (sale['buyer_confirmed'] or 0)
        b_time = now_str if (role == 'buyer' and not sale['buyer_confirmed']) else sale['buyer_confirmed_at']
        f_conf = 1 if (role == 'farmer' or sale['farmer_confirmed'] == 1) else (sale['farmer_confirmed'] or 0)
        f_time = now_str if (role == 'farmer' and not sale['farmer_confirmed']) else sale['farmer_confirmed_at']
        p_ver = 1 if (payment_verified or sale['payment_verified'] == 1) else (sale['payment_verified'] or 0)

        # Both must confirm and payment verified
        is_completed = (b_conf == 1 and f_conf == 1 and p_ver == 1)
        new_status = 'Completed' if is_completed else 'Confirmed'

        cursor.execute("""
            UPDATE direct_sales
            SET buyer_confirmed = ?,
                buyer_confirmed_at = ?,
                farmer_confirmed = ?,
                farmer_confirmed_at = ?,
                payment_verified = ?,
                status = ?,
                notes = COALESCE(?, notes),
                updated_at = ?
            WHERE id = ?
        """, (b_conf, b_time, f_conf, f_time, p_ver, new_status, notes, now_str, sale_id))

        if is_completed:
            sold_qty = float(sale['final_quantity'])

            # 1. Decrement rescue_products inventory
            if sale['rescue_product_id']:
                cursor.execute("""
                    UPDATE rescue_products
                    SET quantity = MAX(0, quantity - ?),
                        status = CASE WHEN quantity - ? <= 0 THEN 'Sold' ELSE 'Partially Reserved' END,
                        updated_at = ?
                    WHERE id = ?
                """, (sold_qty, sold_qty, now_str, sale['rescue_product_id']))

            # 2. Decrement listings inventory and increment rescued_from_waste
            if sale['listing_id']:
                cursor.execute("""
                    UPDATE listings
                    SET quantity = MAX(0, quantity - ?),
                        status = CASE WHEN quantity - ? <= 0 THEN 'Sold' ELSE 'Available' END,
                        rescued_from_waste = rescued_from_waste + ?,
                        updated_at = ?
                    WHERE id = ?
                """, (sold_qty, sold_qty, int(sold_qty), now_str, sale['listing_id']))

            # 3. Update meeting status to Completed
            if sale['meeting_id']:
                cursor.execute("""
                    UPDATE direct_meetings
                    SET status = 'Completed', updated_at = ?
                    WHERE id = ?
                """, (now_str, sale['meeting_id']))

            # 4. Record in activity log
            cursor.execute("""
                INSERT INTO activity_logs (action, details, user_email)
                VALUES (?, ?, ?)
            """, (
                'DIRECT_SALE_COMPLETED',
                f"Direct Meet & Sell #{sale['sale_code']} completed: {sold_qty} kg of {sale['product_name']} for ₹{sale['total_amount']}",
                f"Farmer ID {sale['farmer_id']} & Buyer ID {sale['buyer_id']}"
            ))

        conn.commit()
        conn.close()

        if is_completed:
            # 5. Notify both parties
            buyer_msg = f"Direct Sale #{sale['sale_code']} complete! Receipt #{sale['receipt_number']} generated. Thank you for rescuing fresh farm produce!"
            farmer_msg = f"Direct Sale #{sale['sale_code']} complete! Sold {sold_qty} kg for ₹{sale['total_amount']} via {sale['payment_method']}."
            create_notification(sale['buyer_id'], "Direct Sale Completed 🎉", buyer_msg, notif_type='order', link=f"/direct-sale/{sale_id}/receipt")
            create_notification(sale['farmer_id'], "Direct Sale Completed 🎉", farmer_msg, notif_type='order', link=f"/direct-sale/{sale_id}/receipt")

        msg = "Direct sale completed and finalized! Receipt generated." if is_completed else "Your sale confirmation recorded. Waiting for counterpart."
        return True, msg
    except Exception as e:
        return False, str(e)

def get_direct_sale_by_id(sale_id):
    """Retrieve full direct sale record for details and receipt view."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT ds.*, 
                   f.name as farmer_name, f.phone as farmer_phone, f.email as farmer_email, f.location as farmer_address,
                   b.name as buyer_name, b.phone as buyer_phone, b.email as buyer_email, b.location as buyer_address,
                   dm.meeting_code, dm.proposed_time as meeting_time, dm.meeting_location as confirmed_location,
                   rp.photo as product_photo, rp.quality_grade
            FROM direct_sales ds
            JOIN users f ON ds.farmer_id = f.id
            JOIN users b ON ds.buyer_id = b.id
            LEFT JOIN direct_meetings dm ON ds.meeting_id = dm.id
            LEFT JOIN rescue_products rp ON ds.rescue_product_id = rp.id
            WHERE ds.id = ?
        """, (sale_id,))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None
    except Exception:
        return None

def get_direct_sales_for_user(user_id, role):
    """Retrieve direct sales history for a buyer or farmer."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        col = "farmer_id" if role == 'farmer' else "buyer_id"
        cursor.execute(f"""
            SELECT ds.*, 
                   f.name as farmer_name, f.phone as farmer_phone,
                   b.name as buyer_name, b.phone as buyer_phone,
                   rp.photo as product_photo
            FROM direct_sales ds
            JOIN users f ON ds.farmer_id = f.id
            JOIN users b ON ds.buyer_id = b.id
            LEFT JOIN rescue_products rp ON ds.rescue_product_id = rp.id
            WHERE ds.{col} = ?
            ORDER BY ds.created_at DESC, ds.id DESC
        """, (user_id,))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception:
        return []

def get_direct_chat_messages(user1_id, user2_id, meeting_id=None):
    """Retrieve in-app chat messages between buyer and farmer."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        if meeting_id:
            cursor.execute("""
                SELECT cm.*, u.name as sender_name, u.role as sender_role
                FROM chat_messages cm
                JOIN users u ON cm.sender_id = u.id
                WHERE ((cm.sender_id = ? AND cm.receiver_id = ?) OR (cm.sender_id = ? AND cm.receiver_id = ?))
                  AND (cm.meeting_id = ? OR cm.meeting_id IS NULL)
                ORDER BY cm.created_at ASC
            """, (user1_id, user2_id, user2_id, user1_id, meeting_id))
        else:
            cursor.execute("""
                SELECT cm.*, u.name as sender_name, u.role as sender_role
                FROM chat_messages cm
                JOIN users u ON cm.sender_id = u.id
                WHERE ((cm.sender_id = ? AND cm.receiver_id = ?) OR (cm.sender_id = ? AND cm.receiver_id = ?))
                ORDER BY cm.created_at ASC
            """, (user1_id, user2_id, user2_id, user1_id))

        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception:
        return []

def send_direct_chat_message(sender_id, receiver_id, message, meeting_id=None, listing_id=None):
    """Send an in-app message between counterparties."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        cursor.execute("""
            INSERT INTO chat_messages (
                sender_id, receiver_id, message, meeting_id, listing_id, is_read, created_at
            ) VALUES (?, ?, ?, ?, ?, 0, ?)
        """, (sender_id, receiver_id, message, meeting_id, listing_id, now_str))
        msg_id = cursor.lastrowid
        conn.commit()

        cursor.execute("SELECT name FROM users WHERE id = ?", (sender_id,))
        sender = cursor.fetchone()
        sender_name = sender['name'] if sender else 'User'
        conn.close()

        create_notification(
            receiver_id,
            f"New Message from {sender_name} 💬",
            message[:100],
            notif_type='info',
            link=f"/meeting/{meeting_id}" if meeting_id else f"/direct-messages/{sender_id}"
        )
        return True, "Message sent", msg_id
    except Exception as e:
        return False, str(e), None


    init_db()
    seed_db()
    print("Database initialized and updated successfully.")


# ============================================================================
# BROADCAST ANNOUNCEMENTS & WEATHER ALERT BROADCAST MODULE
# ============================================================================

def create_broadcast_announcement(title, message, category='Weather Alert', severity='Warning',
                                  target_role='all', target_district='All Tamil Nadu',
                                  action_link=None, action_text=None, expires_at=None,
                                  expires_days=None, created_by='Platform Administrator'):
    """Create a new platform-wide or role/district targeted announcement."""
    try:
        if expires_days and not expires_at:
            from datetime import timedelta
            expires_at = (datetime.now() + timedelta(days=int(expires_days))).strftime('%Y-%m-%d')
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO broadcast_announcements (
                title, message, category, severity, target_role, target_district,
                action_link, action_text, expires_at, created_by, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        """, (title.strip(), message.strip(), category, severity, target_role,
              target_district or 'All Tamil Nadu', action_link, action_text,
              expires_at, created_by))
        ann_id = cursor.lastrowid
        conn.commit()

        # If it's a Weather Alert, also add to weather_alerts table for backward compatibility
        if category == 'Weather Alert':
            try:
                cursor.execute("""
                    INSERT INTO weather_alerts (
                        district, severity, condition, temperature, rainfall_prob, affected_crops, title, advice, valid_until
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    target_district if target_district != 'All Tamil Nadu' else 'Tamil Nadu Statewide',
                    severity if severity in ('Info', 'Advisory', 'Warning', 'Critical') else 'Warning',
                    title[:40],
                    30,
                    55,
                    'All District Crops',
                    title,
                    message,
                    expires_at
                ))
                conn.commit()
            except Exception:
                pass

        conn.close()
        return True, "Broadcast announcement published successfully.", ann_id
    except Exception as e:
        return False, str(e), None

def get_active_broadcast_announcements(role=None, district=None):
    """Retrieve active announcements applicable to a role and/or district."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = """
            SELECT * FROM broadcast_announcements 
            WHERE is_active = 1 
              AND (expires_at IS NULL OR expires_at >= DATE('now'))
        """
        params = []
        if role:
            query += " AND (target_role = 'all' OR target_role = ?)"
            params.append(role)
        if district:
            query += " AND (target_district = 'All Tamil Nadu' OR target_district = ?)"
            params.append(district)

        query += " ORDER BY id DESC"
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"[get_active_broadcast_announcements Error] {e}")
        return []

def get_all_broadcast_announcements(limit=100):
    """Retrieve all announcements for Admin Control Center management."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM broadcast_announcements ORDER BY id DESC LIMIT ?", (limit,))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"[get_all_broadcast_announcements Error] {e}")
        return []

def toggle_broadcast_announcement_status(announcement_id):
    """Toggle announcement between Active (1) and Inactive (0)."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT is_active FROM broadcast_announcements WHERE id = ?", (announcement_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return False, "Announcement not found."
        new_status = 0 if row['is_active'] == 1 else 1
        cursor.execute("UPDATE broadcast_announcements SET is_active = ? WHERE id = ?", (new_status, announcement_id))
        conn.commit()
        conn.close()
        return True, f"Announcement status changed to {'Active' if new_status == 1 else 'Inactive'}."
    except Exception as e:
        return False, str(e)

def delete_broadcast_announcement(announcement_id):
    """Delete an announcement by ID."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM broadcast_announcements WHERE id = ?", (announcement_id,))
        conn.commit()
        conn.close()
        return True, "Announcement deleted successfully."
    except Exception as e:
        return False, str(e)

# ============================================================================
# USER EMAIL VERIFICATION & MANAGEMENT MODULE
# ============================================================================

def generate_user_email_verification_token(user_id):
    """Generate and store a secure verification token for a user."""
    import secrets
    token = secrets.token_urlsafe(32)
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("UPDATE users SET verification_token = ? WHERE id = ?", (token, user_id))
        conn.commit()
        conn.close()
        return token
    except Exception as e:
        print(f"[generate_user_email_verification_token Error] {e}")
        return None

def verify_user_email_by_token(token):
    """Verify a user's email address using their unique verification token."""
    if not token:
        return False, "Invalid verification token.", None
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, email, role, email_verified FROM users WHERE verification_token = ?", (token.strip(),))
        user = cursor.fetchone()
        if not user:
            conn.close()
            return False, "Verification link is invalid or has expired.", None
        
        user_dict = dict(user)
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        cursor.execute("""
            UPDATE users 
            SET email_verified = 1, verified_at = ?, verification_token = NULL 
            WHERE id = ?
        """, (now_str, user_dict['id']))
        conn.commit()
        conn.close()
        return True, f"Email address for {user_dict['name']} has been successfully verified!", user_dict
    except Exception as e:
        return False, str(e), None

def admin_toggle_user_verification(user_id):
    """Admin 1-click manual toggle to verify or unverify a user."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT email_verified, name FROM users WHERE id = ?", (user_id,))
        user = cursor.fetchone()
        if not user:
            conn.close()
            return False, "User not found."
        new_status = 0 if (user['email_verified'] or 0) == 1 else 1
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S') if new_status == 1 else None
        cursor.execute("UPDATE users SET email_verified = ?, verified_at = ? WHERE id = ?", (new_status, now_str, user_id))
        conn.commit()
        conn.close()
        status_text = "Verified ✓" if new_status == 1 else "Unverified ⏳"
        return True, f"User {user['name']} marked as {status_text}."
    except Exception as e:
        return False, str(e)

def get_recent_email_activity_logs(limit=25):
    """Retrieve recent email delivery or simulation activity logs."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM activity_logs 
            WHERE action LIKE '%EMAIL%' 
            ORDER BY id DESC LIMIT ?
        """, (limit,))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"[get_recent_email_activity_logs Error] {e}")
        return []

# ----------------------------------------------------------------------------
# BUYER-FARMER MEETING RESCHEDULING SYSTEM
# ----------------------------------------------------------------------------

def check_meeting_conflict(farmer_id, date_str, time_str, exclude_meeting_id=None):
    """
    Check if a farmer already has a confirmed meeting on the given date and time.
    Returns (has_conflict, conflicting_meeting_dict or None)
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = """
            SELECT * FROM direct_meetings
            WHERE farmer_id = ?
              AND proposed_date = ?
              AND proposed_time = ?
              AND status IN ('Confirmed', 'Accepted')
        """
        params = [farmer_id, date_str, time_str]
        if exclude_meeting_id:
            query += " AND id != ?"
            params.append(exclude_meeting_id)
        cursor.execute(query, params)
        conflict = cursor.fetchone()
        conn.close()
        if conflict:
            return True, dict(conflict)
        return False, None
    except Exception as e:
        print(f"Error checking meeting conflict: {e}")
        return False, None

def request_meeting_reschedule(meeting_id, requester_id, requester_role, proposed_date, proposed_time, reason, proposed_location=None):
    """
    Submit a formal meeting rescheduling request.
    Can be requested by Buyer or Farmer.
    Validates against existing confirmed conflicts.
    Notifies the counterpart.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM direct_meetings WHERE id = ?", (meeting_id,))
        m = cursor.fetchone()
        if not m:
            conn.close()
            return False, "Meeting not found", None

        is_farmer = (m['farmer_id'] == requester_id)
        is_buyer = (m['buyer_id'] == requester_id)
        if not (is_farmer or is_buyer):
            conn.close()
            return False, "Unauthorized: You are not a party in this meeting", None

        if m['status'] in ('Completed', 'Cancelled', 'Rejected'):
            conn.close()
            return False, f"Cannot reschedule a meeting that is {m['status'].lower()}", None

        # Check conflicting schedules for the farmer on the proposed date & time
        conflict, conflict_mtg = check_meeting_conflict(m['farmer_id'], proposed_date, proposed_time, exclude_meeting_id=meeting_id)
        if conflict:
            conn.close()
            return False, f"Conflicting schedule: The farmer already has a confirmed meeting #{conflict_mtg['meeting_code']} on {proposed_date} at {proposed_time}. Please pick another time slot.", None

        actor_role = 'farmer' if is_farmer else 'buyer'
        target_user_id = m['buyer_id'] if is_farmer else m['farmer_id']
        requester_name = m['farmer_name'] if is_farmer else m['buyer_name']
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        # Insert into meeting_reschedule_requests
        cursor.execute("""
            INSERT INTO meeting_reschedule_requests (
                meeting_id, requested_by, requester_id, buyer_id, farmer_id,
                original_date, original_time, proposed_date, proposed_time,
                proposed_location, reason, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)
        """, (
            meeting_id, actor_role, requester_id, m['buyer_id'], m['farmer_id'],
            m['proposed_date'], m['proposed_time'], proposed_date, proposed_time,
            proposed_location or m['meeting_location'], reason, now_str
        ))
        reschedule_id = cursor.lastrowid

        # Update direct_meetings status to Rescheduled
        cursor.execute("""
            UPDATE direct_meetings
            SET status = 'Rescheduled',
                rescheduled_date = ?,
                rescheduled_time = ?,
                rescheduled_location = ?,
                rescheduled_by = ?,
                updated_at = ?
            WHERE id = ?
        """, (
            proposed_date, proposed_time,
            proposed_location or m['meeting_location'],
            'Farmer' if is_farmer else 'Buyer',
            now_str, meeting_id
        ))
        conn.commit()
        conn.close()

        # In-app notification
        create_notification(
            target_user_id,
            f"Reschedule Request: Meeting #{m['meeting_code']} 📅",
            f"{requester_name} proposed rescheduling from {m['proposed_date']} {m['proposed_time']} to {proposed_date} {proposed_time}. Reason: {reason or 'Not specified'}.",
            notif_type='order',
            link=f"/meeting/{meeting_id}"
        )

        return True, "Reschedule request submitted successfully. Waiting for counterpart confirmation.", reschedule_id
    except Exception as e:
        return False, str(e), None

def respond_meeting_reschedule(reschedule_id, responder_id, responder_role, action, response_notes=None):
    """
    Counterpart responds to a rescheduling request:
    action: 'accept' or 'reject'
    If accepted: Updates the meeting date & time to the proposed slot and sets status to 'Confirmed'.
    If rejected: Reverts meeting status to 'Confirmed' with the original date/time, maintaining request history.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT r.*, dm.meeting_code, dm.product_name, dm.farmer_name, dm.buyer_name, dm.meeting_location
            FROM meeting_reschedule_requests r
            JOIN direct_meetings dm ON r.meeting_id = dm.id
            WHERE r.id = ?
        """, (reschedule_id,))
        req = cursor.fetchone()
        if not req:
            conn.close()
            return False, "Reschedule request not found"

        req_dict = dict(req)
        # Check authorization: Responder must be the counterpart
        if req_dict['requested_by'] == 'buyer':
            if responder_id != req_dict['farmer_id'] and responder_role != 'admin':
                conn.close()
                return False, "Unauthorized: Only the farmer can respond to this reschedule request"
        else:
            if responder_id != req_dict['buyer_id'] and responder_role != 'admin':
                conn.close()
                return False, "Unauthorized: Only the buyer can respond to this reschedule request"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        action_clean = str(action or '').strip().lower()

        if action_clean in ('accept', 'accepted'):
            # Check for conflicting schedules for the farmer at this confirmed slot
            conflict, conflict_mtg = check_meeting_conflict(req_dict['farmer_id'], req_dict['proposed_date'], req_dict['proposed_time'], exclude_meeting_id=req_dict['meeting_id'])
            if conflict:
                conn.close()
                return False, f"Schedule conflict detected: Confirmed meeting #{conflict_mtg['meeting_code']} already exists at that slot."

            # Update request
            cursor.execute("""
                UPDATE meeting_reschedule_requests
                SET status = 'Accepted', response_notes = ?, responded_at = ?
                WHERE id = ?
            """, (response_notes, now_str, reschedule_id))

            # Update direct_meetings with the new confirmed schedule
            cursor.execute("""
                UPDATE direct_meetings
                SET proposed_date = ?,
                    proposed_time = ?,
                    meeting_location = COALESCE(?, meeting_location),
                    status = 'Confirmed',
                    updated_at = ?
                WHERE id = ?
            """, (req_dict['proposed_date'], req_dict['proposed_time'], req_dict['proposed_location'], now_str, req_dict['meeting_id']))
            conn.commit()
            conn.close()

            # Notify requester
            notify_user_id = req_dict['requester_id']
            actor_name = req_dict['farmer_name'] if req_dict['requested_by'] == 'buyer' else req_dict['buyer_name']
            create_notification(
                notify_user_id,
                f"Reschedule Accepted! #{req_dict['meeting_code']} ✅",
                f"{actor_name} accepted your reschedule proposal. Confirmed date: {req_dict['proposed_date']} at {req_dict['proposed_time']}.",
                notif_type='order',
                link=f"/meeting/{req_dict['meeting_id']}"
            )
            return True, "Reschedule request accepted. Meeting schedule updated and confirmed!"

        elif action_clean in ('reject', 'rejected'):
            cursor.execute("""
                UPDATE meeting_reschedule_requests
                SET status = 'Rejected', response_notes = ?, responded_at = ?
                WHERE id = ?
            """, (response_notes or 'Declined by counterpart', now_str, reschedule_id))

            # Revert meeting status back to Confirmed with original date
            cursor.execute("""
                UPDATE direct_meetings
                SET status = 'Confirmed', updated_at = ?
                WHERE id = ?
            """, (now_str, req_dict['meeting_id']))
            conn.commit()
            conn.close()

            # Notify requester
            notify_user_id = req_dict['requester_id']
            actor_name = req_dict['farmer_name'] if req_dict['requested_by'] == 'buyer' else req_dict['buyer_name']
            create_notification(
                notify_user_id,
                f"Reschedule Declined #{req_dict['meeting_code']}",
                f"{actor_name} declined the proposed reschedule. Meeting remains scheduled on {req_dict['original_date']} at {req_dict['original_time']}. Note: {response_notes or 'None'}.",
                notif_type='info',
                link=f"/meeting/{req_dict['meeting_id']}"
            )
            return True, "Reschedule request rejected. Original meeting schedule maintained."
        else:
            conn.close()
            return False, f"Unknown action: {action}"
    except Exception as e:
        try:
            conn.close()
        except Exception:
            pass
        return False, str(e)

def get_reschedule_requests_for_user(user_id, role, status_filter='all'):
    """
    Retrieve reschedule requests relevant to the user (farmer or buyer).
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = """
            SELECT r.*, dm.meeting_code, dm.product_name, dm.meeting_location,
                   dm.buyer_name, dm.buyer_phone, dm.farmer_name, dm.farmer_phone
            FROM meeting_reschedule_requests r
            JOIN direct_meetings dm ON r.meeting_id = dm.id
            WHERE (r.buyer_id = ? OR r.farmer_id = ?)
        """
        params = [user_id, user_id]
        if status_filter and status_filter != 'all':
            query += " AND r.status = ?"
            params.append(status_filter)
        query += " ORDER BY r.id DESC"
        cursor.execute(query, params)
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error fetching reschedule requests: {e}")
        return []

def get_meeting_reschedule_history(meeting_id):
    """Retrieve full history of reschedule requests for a specific meeting."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM meeting_reschedule_requests
            WHERE meeting_id = ?
            ORDER BY id DESC
        """, (meeting_id,))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error fetching meeting reschedule history: {e}")
        return []

# ----------------------------------------------------------------------------
# SELLER VERIFICATION SYSTEM
# ----------------------------------------------------------------------------

SAMPLE_DOC_NUMBERS = {
    'TN-AGRI-UZH-2026-88412',
    'TNOCD-ORG-2026-44109',
    'FSSAI-TN-224260009184',
}


def create_seller_verification_otp(farmer_id, target_email='', target_phone=''):
    """Generate a unique 6-digit OTP challenge for multi-factor Seller Verification."""
    import random
    conn = get_db()
    cursor = conn.cursor()
    otp_code = f"{random.randint(100000, 999999)}"
    now = datetime.now()
    expires = now + timedelta(minutes=10)
    cursor.execute("DELETE FROM seller_verification_otps WHERE farmer_id = ? AND verified = 0", (farmer_id,))
    cursor.execute("""
        INSERT INTO seller_verification_otps (farmer_id, target_email, target_phone, otp_code, expires_at, verified, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?)
    """, (farmer_id, target_email, target_phone, otp_code, expires.strftime('%Y-%m-%d %H:%M:%S'), now.strftime('%Y-%m-%d %H:%M:%S')))
    conn.commit()
    conn.close()
    return otp_code, expires.strftime('%Y-%m-%d %H:%M:%S')


def verify_seller_verification_otp(farmer_id, otp_code):
    """Validate a 6-digit Seller Verification OTP challenge."""
    clean_otp = str(otp_code or '').strip()
    if len(clean_otp) != 6 or not clean_otp.isdigit():
        return False, "Please enter a valid 6-digit OTP code."
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT * FROM seller_verification_otps
        WHERE farmer_id = ? AND otp_code = ?
        ORDER BY id DESC LIMIT 1
    """, (farmer_id, clean_otp))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return False, "Invalid OTP code. Please check the 6-digit code and try again."
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    if str(row['expires_at']) < now_str:
        conn.close()
        return False, "OTP code has expired. Tap 'Send Verification OTP' to get a fresh code."
    cursor.execute("""
        UPDATE seller_verification_otps
        SET verified = 1, verified_at = ?
        WHERE id = ?
    """, (now_str, row['id']))
    conn.commit()
    conn.close()
    return True, "OTP identity check verified! You can now submit your Seller Verification."


def has_verified_seller_otp(farmer_id):
    """Check if farmer completed a seller verification OTP challenge within the last 24 hours."""
    conn = get_db()
    cutoff = (datetime.now() - timedelta(hours=24)).strftime('%Y-%m-%d %H:%M:%S')
    row = conn.execute("""
        SELECT verified_at FROM seller_verification_otps
        WHERE farmer_id = ? AND verified = 1 AND verified_at >= ?
        ORDER BY id DESC LIMIT 1
    """, (farmer_id, cutoff)).fetchone()
    conn.close()
    return (True, row['verified_at']) if row else (False, None)


def submit_seller_verification(farmer_id, seller_name, mobile_number, farm_name=None, farm_address=None,
                               farm_location=None, district=None, document_type='Farmer ID / Uzhavar Attai', document_number=None,
                               document_file=None, additional_document_file=None, email=None,
                               aadhaar_last4=None, pan_or_gst=None, upi_or_bank_holder=None,
                               farm_lat=None, farm_lng=None, farm_pincode=None,
                               selfie_proof_file=None, otp_verified=False, otp_verified_at=None):
    """
    Farmer submits multi-factor unique verification details and documents for administrative approval.
    Includes Government ID uniqueness check, unique auth code (FFR-VRF-YYYY-XXXXXX), SHA-256 fingerprint,
    OTP verification check, farm GPS geo-tag, and automatic trust score (0-100%).
    """
    import hashlib
    import secrets
    try:
        conn = get_db()
        cursor = conn.cursor()
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        # Fallback values
        farm_address = (farm_address or '').strip()
        farm_location = (farm_location or farm_address).strip()
        district = (district or 'Tamil Nadu').strip()
        document_type = (document_type or 'Identity Document').strip()
        clean_doc_no = (document_number or '').strip().upper()
        clean_aadhaar = ''.join(ch for ch in str(aadhaar_last4 or '') if ch.isdigit())[-4:]
        clean_pan_gst = (pan_or_gst or '').strip().upper()
        clean_bank = (upi_or_bank_holder or '').strip()
        clean_pin = ''.join(ch for ch in str(farm_pincode or '') if ch.isdigit())[:6]

        # Uniqueness lock: prevent same non-sample Government ID from being used by two different sellers
        if clean_doc_no and clean_doc_no not in SAMPLE_DOC_NUMBERS:
            dup = cursor.execute("""
                SELECT farmer_id FROM seller_verifications
                WHERE UPPER(TRIM(COALESCE(document_number, ''))) = ?
                  AND farmer_id != ?
                  AND status IN ('Verified', 'Verification Pending', 'Pending Verification')
                LIMIT 1
            """, (clean_doc_no, farmer_id)).fetchone()
            if dup:
                conn.close()
                return False, f"Government ID / License '{clean_doc_no}' is already linked to another seller account. Each seller must use a unique ID.", None

        if clean_pan_gst:
            dup_pan = cursor.execute("""
                SELECT farmer_id FROM seller_verifications
                WHERE UPPER(TRIM(COALESCE(pan_or_gst, ''))) = ?
                  AND farmer_id != ?
                  AND status IN ('Verified', 'Verification Pending', 'Pending Verification')
                LIMIT 1
            """, (clean_pan_gst, farmer_id)).fetchone()
            if dup_pan:
                conn.close()
                return False, f"PAN / GST / FSSAI ID '{clean_pan_gst}' is already registered to another seller account.", None

        # Fallback email from user account if not supplied
        if not email:
            cursor.execute("SELECT email FROM users WHERE id = ?", (farmer_id,))
            u_row = cursor.fetchone()
            if u_row:
                email = u_row['email']

        # Compute Multi-Factor Trust Score (0-100%)
        trust_score = 0
        if otp_verified:
            trust_score += 25
        if clean_doc_no or clean_aadhaar:
            trust_score += 25
        if document_file:
            trust_score += 25
        if farm_lat is not None and farm_lng is not None:
            trust_score += 15
        if selfie_proof_file or clean_bank or clean_pan_gst:
            trust_score += 10
        trust_score = min(100, trust_score)

        # Generate Unique Seller Verification Auth ID & Tamper-Evident SHA-256 Fingerprint
        yr = datetime.now().strftime('%Y')
        unique_auth_code = f"FFR-VRF-{yr}-{secrets.token_hex(3).upper()}"
        raw_fp = f"{farmer_id}|{seller_name}|{clean_doc_no}|{clean_aadhaar}|{clean_pan_gst}|{farm_lat}|{farm_lng}|{int(bool(otp_verified))}|{now_str}"
        verification_hash = hashlib.sha256(raw_fp.encode('utf-8')).hexdigest()[:24].upper()

        cursor.execute("""
            INSERT INTO seller_verifications (
                farmer_id, seller_name, mobile_number, farm_name, farm_address,
                farm_location, district, document_type, document_number,
                document_file, additional_document_file, email,
                unique_auth_code, verification_hash, otp_verified, otp_verified_at,
                aadhaar_last4, pan_or_gst, upi_or_bank_holder,
                farm_lat, farm_lng, farm_pincode, selfie_proof_file, trust_score,
                status, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verification Pending', ?)
        """, (
            farmer_id, seller_name, mobile_number, farm_name, farm_address,
            farm_location, district, document_type, clean_doc_no or document_number,
            document_file, additional_document_file, email,
            unique_auth_code, verification_hash, 1 if otp_verified else 0, otp_verified_at,
            clean_aadhaar or None, clean_pan_gst or None, clean_bank or None,
            farm_lat, farm_lng, clean_pin or None, selfie_proof_file, trust_score,
            now_str
        ))
        v_id = cursor.lastrowid

        # Update farmer's profile status in users table
        cursor.execute("""
            UPDATE users
            SET verification_status = 'Verification Pending',
                seller_auth_id = COALESCE(seller_auth_id, ?)
            WHERE id = ?
        """, (unique_auth_code, farmer_id))
        conn.commit()

        # Notify admins
        cursor.execute("SELECT id FROM users WHERE role = 'admin'")
        admins = cursor.fetchall()
        for a in admins:
            create_notification(
                a['id'],
                f"New Seller Verification: {seller_name} ({unique_auth_code}) 🛡️",
                f"Farmer {seller_name} ({district}) submitted unique auth verification • Trust Score: {trust_score}% • OTP: {'Verified' if otp_verified else 'Pending'}.",
                notif_type='info',
                link="/admin"
            )

        conn.close()
        return True, f"Verification submitted ({unique_auth_code}, Trust Score {trust_score}%) and sent for Admin approval.", v_id
    except Exception as e:
        return False, str(e), None

def get_seller_verification_by_farmer_id(farmer_id):
    """Fetch the latest verification request for a farmer."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT sv.*, u.name as user_name, u.email as user_email
            FROM seller_verifications sv
            JOIN users u ON sv.farmer_id = u.id
            WHERE sv.farmer_id = ?
            ORDER BY sv.id DESC LIMIT 1
        """, (farmer_id,))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None
    except Exception as e:
        print(f"Error fetching seller verification: {e}")
        return None

def get_all_seller_verifications(status_filter='all'):
    """Fetch all seller verification requests for admin management."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = """
            SELECT sv.*, u.name as user_name, u.email as user_email, u.phone as user_phone,
                   u.is_verified_seller, u.seller_rating, u.total_reviews
            FROM seller_verifications sv
            JOIN users u ON sv.farmer_id = u.id
        """
        params = []
        if status_filter and status_filter != 'all':
            query += " WHERE sv.status = ?"
            params.append(status_filter)
        query += " ORDER BY sv.id DESC"
        cursor.execute(query, params)
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error fetching all verifications: {e}")
        return []

def admin_review_seller_verification(verification_id, admin_id, action, rejection_reason=None, notes=None):
    """
    Admin approves or rejects seller verification.
    Approve: Sets verification_status='Verified', is_verified_seller=1, awards green badge.
    Reject: Sets verification_status='Rejected', is_verified_seller=0, requires rejection_reason.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM seller_verifications WHERE id = ?", (verification_id,))
        v = cursor.fetchone()
        if not v:
            conn.close()
            return False, "Verification request not found"

        v_dict = dict(v)
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        action_lower = str(action or '').strip().lower()

        # Validate admin_id exists to prevent foreign key errors
        reviewer_id = admin_id
        if reviewer_id:
            cursor.execute("SELECT id FROM users WHERE id = ?", (reviewer_id,))
            if not cursor.fetchone():
                reviewer_id = None

        if action_lower in ('approve', 'verified'):
            cursor.execute("""
                UPDATE seller_verifications
                SET status = 'Verified', admin_notes = ?, rejection_reason = NULL,
                    reviewed_at = ?, reviewed_by = ?
                WHERE id = ?
            """, (notes, now_str, reviewer_id, verification_id))

            auth_code = v_dict.get('unique_auth_code') or f"FFR-VRF-{datetime.now().strftime('%Y')}-{verification_id:06d}"
            cursor.execute("""
                UPDATE users
                SET verification_status = 'Verified', is_verified_seller = 1, seller_auth_id = ?
                WHERE id = ?
            """, (auth_code, v_dict['farmer_id']))
            conn.commit()
            conn.close()

            # Notify the farmer
            create_notification(
                v_dict['farmer_id'],
                f"Seller Verification Approved! ({auth_code}) 🏅",
                f"Congratulations! Your unique Seller Auth ID {auth_code} is now Verified. You display the green Verified Seller badge across all listings.",
                notif_type='order',
                link="/farmer"
            )
            return True, f"Seller verified successfully! Unique Auth ID {auth_code} & green badge enabled."

        elif action_lower in ('reject', 'rejected'):
            if not rejection_reason or not rejection_reason.strip():
                conn.close()
                return False, "Rejection reason is required when rejecting verification"

            cursor.execute("""
                UPDATE seller_verifications
                SET status = 'Rejected', rejection_reason = ?, admin_notes = ?,
                    reviewed_at = ?, reviewed_by = ?
                WHERE id = ?
            """, (rejection_reason.strip(), notes, now_str, reviewer_id, verification_id))

            cursor.execute("""
                UPDATE users
                SET verification_status = 'Rejected', is_verified_seller = 0
                WHERE id = ?
            """, (v_dict['farmer_id'],))
            conn.commit()
            conn.close()

            # Notify the farmer
            create_notification(
                v_dict['farmer_id'],
                "Seller Verification Update ⚠️",
                f"Your seller verification request was rejected. Reason: {rejection_reason.strip()}. Please re-upload valid documents.",
                notif_type='info',
                link="/farmer"
            )
            return True, "Verification request rejected."
        else:
            conn.close()
            return False, f"Unknown action: {action}"
    except Exception as e:
        try:
            conn.close()
        except Exception:
            pass
        return False, str(e)

def get_verification_stats():
    """Summary counts for admin verification dashboard."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM seller_verifications")
        total = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM seller_verifications WHERE status = 'Verified'")
        verified = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM seller_verifications WHERE status = 'Verification Pending'")
        pending = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM seller_verifications WHERE status = 'Rejected'")
        rejected = cursor.fetchone()[0]
        conn.close()
        return {
            'total': total,
            'verified': verified,
            'pending': pending,
            'rejected': rejected
        }
    except Exception as e:
        print(f"Error fetching verification stats: {e}")
        return {'total': 0, 'verified': 0, 'pending': 0, 'rejected': 0}

# ----------------------------------------------------------------------------
# BUYER REVIEW AND RATING SYSTEM
# ----------------------------------------------------------------------------

def submit_buyer_review(buyer_id, farmer_id=None, rating=5.0, comment='', quality_rating=5.0,
                        freshness_rating=5.0, communication_rating=5.0, price_rating=5.0,
                        overall_rating=None, meeting_id=None, transaction_id=None, product_id=None,
                        review_photo=None, product_photo=None, order_id=None, review_title=None,
                        delivery_rating=5.0):
    """
    Buyer submits a review with 1-5 star ratings, detailed category scores, title, and optional photo.
    Enforces 1 review per completed delivered order, transaction, or meeting.
    Strict eligibility check: orders must have status in ('Delivered', 'Completed').
    Recalculates seller average rating and total reviews.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()

        # Buyer info
        cursor.execute("SELECT name FROM users WHERE id = ?", (buyer_id,))
        b_row = cursor.fetchone()
        if not b_row:
            conn.close()
            return False, "Buyer account not found", None
        buyer_name = b_row['name']

        # Product & farmer resolution from order_id if supplied
        prod_name = None
        if order_id:
            cursor.execute("""
                SELECT e.*, l.farmer_id as l_farmer_id, l.crop_name, l.photo as listing_photo
                FROM enquiries e
                JOIN listings l ON e.listing_id = l.id
                WHERE e.id = ?
            """, (order_id,))
            o_row = cursor.fetchone()
            if not o_row:
                conn.close()
                return False, "Order not found", None

            if o_row['buyer_id'] != buyer_id:
                conn.close()
                return False, "Unauthorized: You did not place this order", None

            # Strictly verify delivery status: only Delivered or Completed allowed
            if o_row['status'] not in ('Delivered', 'Completed'):
                conn.close()
                return False, f"Reviews can only be submitted after the produce has been successfully delivered (current status: {o_row['status']}).", None

            # Enforce single review per order
            cursor.execute("SELECT id FROM buyer_reviews WHERE buyer_id = ? AND order_id = ?", (buyer_id, order_id))
            if cursor.fetchone():
                conn.close()
                return False, "You have already submitted a review for this delivered order.", None

            farmer_id = o_row['l_farmer_id']
            prod_name = o_row['crop_name']
            if not product_photo:
                product_photo = o_row['fresh_product_image'] or o_row['listing_photo']

        # Farmer info
        if not farmer_id and meeting_id:
            cursor.execute("SELECT farmer_id, product_name FROM direct_meetings WHERE id = ?", (meeting_id,))
            m_row = cursor.fetchone()
            if m_row:
                farmer_id = m_row['farmer_id']
                if not prod_name:
                    prod_name = m_row['product_name']

        cursor.execute("SELECT name FROM users WHERE id = ?", (farmer_id,))
        f_row = cursor.fetchone()
        if not f_row:
            conn.close()
            return False, "Seller account not found", None
        farmer_name = f_row['name']

        # Product name resolution for meeting / transaction / product_id
        if meeting_id and not prod_name:
            cursor.execute("SELECT product_name FROM direct_meetings WHERE id = ?", (meeting_id,))
            m_row = cursor.fetchone()
            if m_row:
                prod_name = m_row['product_name']
        elif transaction_id and not prod_name:
            cursor.execute("SELECT product_name FROM direct_sales WHERE id = ?", (transaction_id,))
            s_row = cursor.fetchone()
            if s_row:
                prod_name = s_row['product_name']

        if not prod_name and product_id:
            cursor.execute("SELECT product_name FROM rescue_products WHERE id = ?", (product_id,))
            rp = cursor.fetchone()
            if rp and rp['product_name']:
                prod_name = rp['product_name']
            else:
                cursor.execute("SELECT crop_name FROM listings WHERE id = ?", (product_id,))
                lp = cursor.fetchone()
                if lp and lp['crop_name']:
                    prod_name = lp['crop_name']

        # Product photo resolution
        if not product_photo and product_id:
            cursor.execute("SELECT photo FROM rescue_products WHERE id = ?", (product_id,))
            rp = cursor.fetchone()
            if rp and rp['photo']:
                product_photo = rp['photo']
            else:
                cursor.execute("SELECT photo FROM listings WHERE id = ?", (product_id,))
                lp = cursor.fetchone()
                if lp and lp['photo']:
                    product_photo = lp['photo']

        if not product_photo and meeting_id:
            cursor.execute("SELECT l.photo FROM direct_meetings m JOIN listings l ON m.listing_id = l.id WHERE m.id = ?", (meeting_id,))
            mp = cursor.fetchone()
            if mp and mp[0]:
                product_photo = mp[0]

        # Enforce 1 review per meeting or per transaction
        if meeting_id:
            cursor.execute("SELECT id FROM buyer_reviews WHERE buyer_id = ? AND meeting_id = ?", (buyer_id, meeting_id))
            if cursor.fetchone():
                conn.close()
                return False, "You have already reviewed this meeting", None
        if transaction_id:
            cursor.execute("SELECT id FROM buyer_reviews WHERE buyer_id = ? AND transaction_id = ?", (buyer_id, transaction_id))
            if cursor.fetchone():
                conn.close()
                return False, "You have already reviewed this purchase transaction", None

        # Validate rating range
        r = float(rating)
        if r < 1 or r > 5:
            conn.close()
            return False, "Rating must be between 1 and 5 stars", None

        q_r = max(1.0, min(5.0, float(quality_rating or 5.0)))
        f_r = max(1.0, min(5.0, float(freshness_rating or 5.0)))
        c_r = max(1.0, min(5.0, float(communication_rating or 5.0)))
        p_r = max(1.0, min(5.0, float(price_rating or 5.0)))
        d_r = max(1.0, min(5.0, float(delivery_rating or 5.0)))
        o_r = max(1.0, min(5.0, float(overall_rating or r)))

        clean_title = (review_title or '').strip()
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        cursor.execute("""
            INSERT INTO buyer_reviews (
                buyer_id, farmer_id, transaction_id, meeting_id, product_id, order_id,
                buyer_name, farmer_name, product_name, rating,
                quality_rating, freshness_rating, communication_rating, price_rating, delivery_rating, overall_rating,
                review_title, comment, review_photo, product_photo, is_verified_purchase, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        """, (
            buyer_id, farmer_id, transaction_id, meeting_id, product_id, order_id,
            buyer_name, farmer_name, prod_name, r,
            q_r, f_r, c_r, p_r, d_r, o_r,
            clean_title, comment or '', review_photo, product_photo, now_str
        ))
        review_id = cursor.lastrowid

        # Recalculate seller rating and total reviews
        cursor.execute("""
            SELECT COUNT(*), AVG(rating) FROM buyer_reviews WHERE farmer_id = ?
        """, (farmer_id,))
        count_row = cursor.fetchone()
        tot_reviews = count_row[0] or 0
        avg_rating = round(float(count_row[1] or 0.0), 2)

        cursor.execute("""
            UPDATE users
            SET seller_rating = ?, total_reviews = ?
            WHERE id = ?
        """, (avg_rating, tot_reviews, farmer_id))
        conn.commit()
        conn.close()

        # In-app notification to the farmer
        create_notification(
            farmer_id,
            f"New Buyer Review: {r} Stars ⭐",
            f"{buyer_name} left a {r}★ review: \"{(comment or '')[:60]}...\"",
            notif_type='order',
            link="/farmer"
        )

        return True, "Review submitted successfully!", review_id
    except Exception as e:
        return False, str(e), None

def get_farmer_reviews(farmer_id, limit=50):
    """Retrieve all buyer reviews for a farmer."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM buyer_reviews
            WHERE farmer_id = ?
            ORDER BY id DESC LIMIT ?
        """, (farmer_id, limit))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error fetching farmer reviews: {e}")
        return []

def get_farmer_rating_summary(farmer_id):
    """
    Calculate full rating statistics: average, total count, 1-5 breakdown, category averages.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT COUNT(*), AVG(rating),
                   AVG(quality_rating), AVG(freshness_rating),
                   AVG(communication_rating), AVG(price_rating), AVG(overall_rating)
            FROM buyer_reviews
            WHERE farmer_id = ?
        """, (farmer_id,))
        agg = cursor.fetchone()
        total = agg[0] or 0
        avg_rating = round(float(agg[1] or 0.0), 1)

        cat_avgs = {
            'quality': round(float(agg[2] or 5.0), 1),
            'freshness': round(float(agg[3] or 5.0), 1),
            'communication': round(float(agg[4] or 5.0), 1),
            'price': round(float(agg[5] or 5.0), 1),
            'overall': round(float(agg[6] or 5.0), 1)
        }

        # Breakdown by star rating 1 to 5
        breakdown = {5: 0, 4: 0, 3: 0, 2: 0, 1: 0}
        cursor.execute("""
            SELECT CAST(ROUND(rating) AS INTEGER) as star, COUNT(*)
            FROM buyer_reviews
            WHERE farmer_id = ?
            GROUP BY star
        """, (farmer_id,))
        for row in cursor.fetchall():
            s = int(row[0])
            if s in breakdown:
                breakdown[s] = row[1]

        # Calculate percentages
        percentages = {}
        for s in range(1, 6):
            percentages[s] = round((breakdown[s] / total * 100), 1) if total > 0 else 0

        conn.close()
        return {
            'average_rating': avg_rating,
            'total_reviews': total,
            'breakdown': breakdown,
            'percentages': percentages,
            'categories': cat_avgs
        }
    except Exception as e:
        print(f"Error calculating rating summary: {e}")
        return {
            'average_rating': 0.0,
            'total_reviews': 0,
            'breakdown': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
            'percentages': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
            'categories': {'quality': 0, 'freshness': 0, 'communication': 0, 'price': 0, 'overall': 0}
        }

def get_seller_product_reviews_dashboard(farmer_id):
    """
    Fetch comprehensive product-wise reviews, overall stats, and product groupings
    for a seller's dashboard.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()

        # 1. Fetch all reviews for this seller with buyer info
        cursor.execute("""
            SELECT br.*, 
                   u.name as buyer_full_name, u.location as buyer_location,
                   u.district as buyer_district, u.user_type as buyer_type
            FROM buyer_reviews br
            LEFT JOIN users u ON br.buyer_id = u.id
            WHERE br.farmer_id = ?
            ORDER BY br.id DESC
        """, (farmer_id,))
        review_rows = cursor.fetchall()
        
        reviews = []
        for r in review_rows:
            rd = dict(r)
            # Resolve product photo if missing
            if not rd.get('product_photo') and rd.get('product_id'):
                cursor.execute("SELECT photo FROM listings WHERE id = ?", (rd['product_id'],))
                lp = cursor.fetchone()
                if lp and lp[0]:
                    rd['product_photo'] = lp[0]
                else:
                    cursor.execute("SELECT photo FROM rescue_products WHERE id = ?", (rd['product_id'],))
                    rp = cursor.fetchone()
                    if rp and rp[0]:
                        rd['product_photo'] = rp[0]
            if not rd.get('product_photo') and rd.get('product_name'):
                cursor.execute("SELECT photo FROM listings WHERE crop_name = ? AND photo IS NOT NULL LIMIT 1", (rd['product_name'],))
                lp2 = cursor.fetchone()
                if lp2 and lp2[0]:
                    rd['product_photo'] = lp2[0]
            
            # Buyer display initials and name
            b_name = rd.get('buyer_name') or rd.get('buyer_full_name') or 'Verified Buyer'
            rd['buyer_name'] = b_name
            parts = b_name.split()
            rd['buyer_initials'] = (parts[0][0] + (parts[1][0] if len(parts) > 1 else '')).upper() if parts else 'VB'
            reviews.append(rd)

        # 2. Product-wise grouping
        products_map = {}
        for r in reviews:
            p_name = r.get('product_name') or 'Direct Farm Harvest'
            if p_name not in products_map:
                products_map[p_name] = {
                    'product_name': p_name,
                    'product_photo': r.get('product_photo'),
                    'product_id': r.get('product_id'),
                    'reviews': [],
                    'total_reviews': 0,
                    'ratings_sum': 0.0,
                    'average_rating': 5.0,
                    'star_counts': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
                    'quality_sum': 0.0,
                    'freshness_sum': 0.0,
                    'communication_sum': 0.0,
                    'price_sum': 0.0,
                    'has_photos_count': 0
                }
            
            if r.get('product_photo') and not products_map[p_name]['product_photo']:
                products_map[p_name]['product_photo'] = r['product_photo']
                
            grp = products_map[p_name]
            grp['reviews'].append(r)
            grp['total_reviews'] += 1
            rating_val = float(r.get('rating') or 5.0)
            grp['ratings_sum'] += rating_val
            star_int = min(5, max(1, int(round(rating_val))))
            grp['star_counts'][star_int] = grp['star_counts'].get(star_int, 0) + 1
            grp['quality_sum'] += float(r.get('quality_rating') or rating_val)
            grp['freshness_sum'] += float(r.get('freshness_rating') or rating_val)
            grp['communication_sum'] += float(r.get('communication_rating') or rating_val)
            grp['price_sum'] += float(r.get('price_rating') or rating_val)
            if r.get('review_photo'):
                grp['has_photos_count'] += 1

        product_groups = []
        for p_name, grp in products_map.items():
            tot = grp['total_reviews']
            grp['average_rating'] = round(grp['ratings_sum'] / tot, 1) if tot > 0 else 5.0
            grp['avg_quality'] = round(grp['quality_sum'] / tot, 1) if tot > 0 else 5.0
            grp['avg_freshness'] = round(grp['freshness_sum'] / tot, 1) if tot > 0 else 5.0
            grp['avg_communication'] = round(grp['communication_sum'] / tot, 1) if tot > 0 else 5.0
            grp['avg_price'] = round(grp['price_sum'] / tot, 1) if tot > 0 else 5.0
            grp['star_percentages'] = {
                s: round((grp['star_counts'][s] / tot * 100), 1) if tot > 0 else 0
                for s in [5, 4, 3, 2, 1]
            }
            product_groups.append(grp)

        product_groups.sort(key=lambda x: (x['total_reviews'], x['average_rating']), reverse=True)

        # 3. Overall Summary Statistics
        total_reviews_count = len(reviews)
        total_products_reviewed = len(product_groups)
        overall_avg = round(sum(r['rating'] for r in reviews) / total_reviews_count, 1) if total_reviews_count > 0 else 5.0
        five_star_reviews = sum(1 for r in reviews if round(float(r['rating'])) == 5)
        four_star_reviews = sum(1 for r in reviews if round(float(r['rating'])) == 4)
        three_star_reviews = sum(1 for r in reviews if round(float(r['rating'])) == 3)
        two_star_reviews = sum(1 for r in reviews if round(float(r['rating'])) == 2)
        one_star_reviews = sum(1 for r in reviews if round(float(r['rating'])) == 1)
        photos_count = sum(1 for r in reviews if r.get('review_photo'))

        star_breakdown = {
            5: five_star_reviews,
            4: four_star_reviews,
            3: three_star_reviews,
            2: two_star_reviews,
            1: one_star_reviews
        }
        star_percentages = {
            s: round((star_breakdown[s] / total_reviews_count * 100), 1) if total_reviews_count > 0 else 0
            for s in [5, 4, 3, 2, 1]
        }

        # Calculate category averages
        cat_averages = {
            'quality': round(sum(float(r.get('quality_rating') or r['rating']) for r in reviews) / total_reviews_count, 1) if total_reviews_count > 0 else 5.0,
            'freshness': round(sum(float(r.get('freshness_rating') or r['rating']) for r in reviews) / total_reviews_count, 1) if total_reviews_count > 0 else 5.0,
            'communication': round(sum(float(r.get('communication_rating') or r['rating']) for r in reviews) / total_reviews_count, 1) if total_reviews_count > 0 else 5.0,
            'price': round(sum(float(r.get('price_rating') or r['rating']) for r in reviews) / total_reviews_count, 1) if total_reviews_count > 0 else 5.0,
        }

        summary = {
            'total_products_reviewed': total_products_reviewed,
            'total_reviews': total_reviews_count,
            'average_rating': overall_avg,
            'five_star_reviews': five_star_reviews,
            'four_star_reviews': four_star_reviews,
            'three_star_reviews': three_star_reviews,
            'two_star_reviews': two_star_reviews,
            'one_star_reviews': one_star_reviews,
            'photos_count': photos_count,
            'star_breakdown': star_breakdown,
            'star_percentages': star_percentages,
            'categories': cat_averages
        }

        conn.close()
        return {
            'reviews': reviews,
            'product_groups': product_groups,
            'summary': summary
        }
    except Exception as e:
        print(f"Error getting seller product reviews dashboard: {e}")
        return {
            'reviews': [],
            'product_groups': [],
            'summary': {
                'total_products_reviewed': 0,
                'total_reviews': 0,
                'average_rating': 5.0,
                'five_star_reviews': 0,
                'four_star_reviews': 0,
                'three_star_reviews': 0,
                'two_star_reviews': 0,
                'one_star_reviews': 0,
                'photos_count': 0,
                'star_breakdown': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
                'star_percentages': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
                'categories': {'quality': 5.0, 'freshness': 5.0, 'communication': 5.0, 'price': 5.0}
            }
        }

def get_completed_transactions_for_review(buyer_id):
    """
    Find completed meetings and completed sales for a buyer that have NOT yet been reviewed.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        
        # 1. Completed direct sales not reviewed
        cursor.execute("""
            SELECT s.id as transaction_id, s.meeting_id, s.farmer_id, s.product_name,
                   s.final_quantity, s.agreed_price_per_kg, s.total_amount, s.created_at,
                   u.name as farmer_name, u.location as farmer_location
            FROM direct_sales s
            JOIN users u ON s.farmer_id = u.id
            WHERE s.buyer_id = ?
              AND s.status = 'Completed'
              AND s.id NOT IN (SELECT transaction_id FROM buyer_reviews WHERE buyer_id = ? AND transaction_id IS NOT NULL)
            ORDER BY s.id DESC
        """, (buyer_id, buyer_id))
        sales = [dict(r) for r in cursor.fetchall()]

        # 2. Completed meetings not reviewed
        cursor.execute("""
            SELECT m.id as meeting_id, NULL as transaction_id, m.farmer_id, m.product_name,
                   m.required_quantity as final_quantity, m.meeting_location, m.proposed_date,
                   u.name as farmer_name, u.location as farmer_location
            FROM direct_meetings m
            JOIN users u ON m.farmer_id = u.id
            WHERE m.buyer_id = ?
              AND m.status = 'Completed'
              AND m.id NOT IN (SELECT meeting_id FROM buyer_reviews WHERE buyer_id = ? AND meeting_id IS NOT NULL)
            ORDER BY m.id DESC
        """, (buyer_id, buyer_id))
        meetings = [dict(r) for r in cursor.fetchall()]

        conn.close()
        return {'sales': sales, 'meetings': meetings}
    except Exception as e:
        print(f"Error fetching completed transactions for review: {e}")
        return {'sales': [], 'meetings': []}

def get_buyer_reviews_submitted(buyer_id, limit=50):
    """Retrieve all reviews submitted by this buyer."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT r.*, u.name as farmer_name, u.location as farmer_location
            FROM buyer_reviews r
            JOIN users u ON r.farmer_id = u.id
            WHERE r.buyer_id = ?
            ORDER BY r.id DESC LIMIT ?
        """, (buyer_id, limit))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error fetching buyer reviews: {e}")
        return []

def get_all_buyer_reviews(limit=100):
    """Retrieve all reviews across the platform for admin monitoring."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT r.*, b.name as buyer_name, b.email as buyer_email,
                   f.name as farmer_name, f.email as farmer_email
            FROM buyer_reviews r
            JOIN users b ON r.buyer_id = b.id
            JOIN users f ON r.farmer_id = f.id
            ORDER BY r.id DESC LIMIT ?
        """, (limit,))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error fetching all reviews: {e}")
        return []

def delete_buyer_review(review_id):
    """Admin function to delete an inappropriate review and recalculate rating."""
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT farmer_id FROM buyer_reviews WHERE id = ?", (review_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return False, "Review not found"
        farmer_id = row['farmer_id']

        cursor.execute("DELETE FROM buyer_reviews WHERE id = ?", (review_id,))
        
        # Recalculate farmer rating
        cursor.execute("SELECT COUNT(*), AVG(rating) FROM buyer_reviews WHERE farmer_id = ?", (farmer_id,))
        agg = cursor.fetchone()
        tot = agg[0] or 0
        avg = round(float(agg[1] or 0.0), 2)

        cursor.execute("UPDATE users SET seller_rating = ?, total_reviews = ? WHERE id = ?", (avg, tot, farmer_id))
        conn.commit()
        conn.close()
        return True, "Review removed and seller rating recalculated"
    except Exception as e:
        return False, str(e)

def update_buyer_review(review_id, buyer_id, rating, comment, quality_rating=None,
                        freshness_rating=None, communication_rating=None, price_rating=None,
                        overall_rating=None, review_photo=None, review_title=None, delivery_rating=None):
    """
    Allow a buyer to edit their existing submitted review.
    Updates ratings, title, comments, optional produce photo, and recalculates the seller's aggregate score.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM buyer_reviews WHERE id = ?", (review_id,))
        review = cursor.fetchone()
        if not review:
            conn.close()
            return False, "Review record not found", None

        # Verify ownership: only original buyer (or admin) can edit
        if review['buyer_id'] != buyer_id:
            conn.close()
            return False, "Unauthorized: You can only edit your own reviews", None

        farmer_id = review['farmer_id']
        r = float(rating)
        if r < 1 or r > 5:
            conn.close()
            return False, "Rating must be between 1 and 5 stars", None

        q_r = max(1.0, min(5.0, float(quality_rating if quality_rating is not None else review['quality_rating'] or r)))
        f_r = max(1.0, min(5.0, float(freshness_rating if freshness_rating is not None else review['freshness_rating'] or r)))
        c_r = max(1.0, min(5.0, float(communication_rating if communication_rating is not None else review['communication_rating'] or r)))
        p_r = max(1.0, min(5.0, float(price_rating if price_rating is not None else review['price_rating'] or r)))
        d_r = max(1.0, min(5.0, float(delivery_rating if delivery_rating is not None else (review['delivery_rating'] if 'delivery_rating' in review.keys() and review['delivery_rating'] else f_r))))
        o_r = max(1.0, min(5.0, float(overall_rating if overall_rating is not None else r)))
        clean_title = (review_title or (review['review_title'] if 'review_title' in review.keys() and review['review_title'] else '')).strip()

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        if review_photo:
            cursor.execute("""
                UPDATE buyer_reviews
                SET rating = ?,
                    review_title = ?,
                    comment = ?,
                    quality_rating = ?,
                    freshness_rating = ?,
                    communication_rating = ?,
                    price_rating = ?,
                    delivery_rating = ?,
                    overall_rating = ?,
                    review_photo = ?,
                    updated_at = ?
                WHERE id = ?
            """, (r, clean_title, comment or '', q_r, f_r, c_r, p_r, d_r, o_r, review_photo, now_str, review_id))
        else:
            cursor.execute("""
                UPDATE buyer_reviews
                SET rating = ?,
                    review_title = ?,
                    comment = ?,
                    quality_rating = ?,
                    freshness_rating = ?,
                    communication_rating = ?,
                    price_rating = ?,
                    delivery_rating = ?,
                    overall_rating = ?,
                    updated_at = ?
                WHERE id = ?
            """, (r, clean_title, comment or '', q_r, f_r, c_r, p_r, d_r, o_r, now_str, review_id))

        # Recalculate seller rating and total reviews
        cursor.execute("SELECT COUNT(*), AVG(rating) FROM buyer_reviews WHERE farmer_id = ?", (farmer_id,))
        count_row = cursor.fetchone()
        tot_reviews = count_row[0] or 0
        avg_rating = round(float(count_row[1] or 0.0), 2)

        cursor.execute("""
            UPDATE users
            SET seller_rating = ?, total_reviews = ?
            WHERE id = ?
        """, (avg_rating, tot_reviews, farmer_id))
        conn.commit()
        conn.close()

        return True, "Review updated successfully!", review_id
    except Exception as e:
        try:
            conn.close()
        except Exception:
            pass
        return False, str(e), None

def respond_seller_review(review_id, farmer_id, response_text):
    """
    Seller responds to a buyer review. Validates farmer ownership.
    Stores response text and timestamp, and notifies buyer.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM buyer_reviews WHERE id = ?", (review_id,))
        rev = cursor.fetchone()
        if not rev:
            conn.close()
            return False, "Review not found"
        if rev['farmer_id'] != farmer_id:
            conn.close()
            return False, "Unauthorized: You can only respond to reviews on your own farm produce"

        clean_resp = (response_text or '').strip()
        if not clean_resp:
            conn.close()
            return False, "Response text cannot be empty"

        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        cursor.execute("""
            UPDATE buyer_reviews
            SET seller_response = ?,
                seller_responded_at = ?,
                updated_at = ?
            WHERE id = ?
        """, (clean_resp, now_str, now_str, review_id))
        conn.commit()
        conn.close()

        # In-app notification to buyer
        create_notification(
            rev['buyer_id'],
            f"Farmer Response to Your Review on {rev['product_name'] or 'Produce'} 🌾",
            f"The farmer replied: \"{clean_resp[:70]}...\"",
            notif_type='order',
            link="/buyer#reviews"
        )
        return True, "Response posted successfully!"
    except Exception as e:
        try:
            conn.close()
        except Exception:
            pass
        return False, str(e)

def get_product_reviews(product_id=None, crop_name=None, farmer_id=None, limit=50):
    """
    Retrieve customer reviews specifically for a produce listing or farmer,
    ordered by latest reviews first.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()
        query = """
            SELECT r.*, u.phone as buyer_phone, u.location as buyer_location
            FROM buyer_reviews r
            LEFT JOIN users u ON r.buyer_id = u.id
            WHERE 1=1
        """
        params = []
        if product_id:
            query += " AND (r.product_id = ? OR r.product_name = ? OR r.farmer_id = ?)"
            params.extend([product_id, crop_name or '', farmer_id or 0])
        elif crop_name and farmer_id:
            query += " AND (r.product_name LIKE ? OR r.farmer_id = ?)"
            params.extend([f"%{crop_name}%", farmer_id])
        elif farmer_id:
            query += " AND r.farmer_id = ?"
            params.append(farmer_id)

        query += " ORDER BY r.id DESC LIMIT ?"
        params.append(limit)

        cursor.execute(query, params)
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]
    except Exception as e:
        print(f"Error fetching product reviews: {e}")
        return []

def get_product_rating_summary(product_id=None, crop_name=None, farmer_id=None):
    """
    Calculate customer rating stats for this produce/farmer:
    average rating, total count, 5-star to 1-star breakdown counts, and category scores.
    """
    try:
        conn = get_db()
        cursor = conn.cursor()

        query = "SELECT rating, quality_rating, freshness_rating, communication_rating, price_rating, overall_rating FROM buyer_reviews WHERE 1=1"
        params = []
        if product_id:
            query += " AND (product_id = ? OR product_name = ? OR farmer_id = ?)"
            params.extend([product_id, crop_name or '', farmer_id or 0])
        elif crop_name and farmer_id:
            query += " AND (product_name LIKE ? OR farmer_id = ?)"
            params.extend([f"%{crop_name}%", farmer_id])
        elif farmer_id:
            query += " AND farmer_id = ?"
            params.append(farmer_id)

        cursor.execute(query, params)
        rows = cursor.fetchall()
        conn.close()

        total = len(rows)
        if total == 0:
            return {
                'total_reviews': 0,
                'average_rating': 5.0,
                'star_counts': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
                'star_percentages': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
                'avg_quality': 5.0,
                'avg_freshness': 5.0,
                'avg_communication': 5.0,
                'avg_price': 5.0
            }

        star_counts = {5: 0, 4: 0, 3: 0, 2: 0, 1: 0}
        sum_rating = 0.0
        sum_q = 0.0
        sum_f = 0.0
        sum_c = 0.0
        sum_p = 0.0

        for r in rows:
            r_val = float(r['rating'] or 5.0)
            star_key = max(1, min(5, int(round(r_val))))
            star_counts[star_key] += 1
            sum_rating += r_val
            sum_q += float(r['quality_rating'] or r_val)
            sum_f += float(r['freshness_rating'] or r_val)
            sum_c += float(r['communication_rating'] or r_val)
            sum_p += float(r['price_rating'] or r_val)

        star_percentages = {s: int(round((star_counts[s] / total) * 100)) for s in star_counts}

        return {
            'total_reviews': total,
            'average_rating': round(sum_rating / total, 1),
            'star_counts': star_counts,
            'star_percentages': star_percentages,
            'avg_quality': round(sum_q / total, 1),
            'avg_freshness': round(sum_f / total, 1),
            'avg_communication': round(sum_c / total, 1),
            'avg_price': round(sum_p / total, 1)
        }
    except Exception as e:
        print(f"Error computing rating summary: {e}")
        return {
            'total_reviews': 0,
            'average_rating': 5.0,
            'star_counts': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
            'star_percentages': {5: 0, 4: 0, 3: 0, 2: 0, 1: 0},
            'avg_quality': 5.0,
            'avg_freshness': 5.0,
            'avg_communication': 5.0,
            'avg_price': 5.0
        }

def is_buyer_eligible_for_product_review(buyer_id, product_id=None, crop_name=None, farmer_id=None):
    """
    Check if buyer is eligible to write a review.
    A buyer is eligible after a successful purchase, delivery, or completed direct meeting.
    Returns: (is_eligible, already_reviewed, existing_review, context_data)
    """
    try:
        conn = get_db()
        cursor = conn.cursor()

        # Check existing review first
        existing_review = None
        if product_id:
            cursor.execute("SELECT * FROM buyer_reviews WHERE buyer_id = ? AND product_id = ?", (buyer_id, product_id))
            existing_review = cursor.fetchone()

        if not existing_review and farmer_id:
            if crop_name:
                cursor.execute("SELECT * FROM buyer_reviews WHERE buyer_id = ? AND farmer_id = ? AND product_name LIKE ?", (buyer_id, farmer_id, f"%{crop_name}%"))
                existing_review = cursor.fetchone()
            if not existing_review:
                cursor.execute("SELECT * FROM buyer_reviews WHERE buyer_id = ? AND farmer_id = ?", (buyer_id, farmer_id))
                existing_review = cursor.fetchone()

        if existing_review:
            conn.close()
            return True, True, dict(existing_review), {}

        # Check completed purchases in direct_sales
        context = {}
        if farmer_id:
            cursor.execute("""
                SELECT id, product_name FROM direct_sales
                WHERE buyer_id = ? AND farmer_id = ? AND status = 'Completed'
                ORDER BY id DESC LIMIT 1
            """, (buyer_id, farmer_id))
            s = cursor.fetchone()
            if s:
                context['transaction_id'] = s['id']
                context['product_name'] = s['product_name']
                conn.close()
                return True, False, None, context

        # Check completed meetings in direct_meetings
        if farmer_id:
            cursor.execute("""
                SELECT id, product_name FROM direct_meetings
                WHERE buyer_id = ? AND farmer_id = ? AND status = 'Completed'
                ORDER BY id DESC LIMIT 1
            """, (buyer_id, farmer_id))
            m = cursor.fetchone()
            if m:
                context['meeting_id'] = m['id']
                context['product_name'] = m['product_name']
                conn.close()
                return True, False, None, context

        # Check delivered/completed orders in enquiries table
        cursor.execute("""
            SELECT e.id, l.crop_name, l.farmer_id
            FROM enquiries e
            JOIN listings l ON e.listing_id = l.id
            WHERE e.buyer_id = ? AND (l.farmer_id = ? OR ? IS NULL)
              AND (e.status IN ('Delivered', 'Completed', 'Confirmed', 'Dispatched') OR e.delivery_status IN ('Delivered', 'Completed'))
            ORDER BY e.id DESC LIMIT 1
        """, (buyer_id, farmer_id, farmer_id))
        enq = cursor.fetchone()
        if enq:
            context['enquiry_id'] = enq['id']
            context['product_name'] = enq['crop_name']
            conn.close()
            return True, False, None, context

        conn.close()
        return False, False, None, {}
    except Exception as e:
        print(f"Error checking buyer eligibility: {e}")
        return False, False, None, {}

def seed_sample_buyer_reviews(conn=None):
    """
    Seed initial authentic buyer reviews with photos and category ratings
    for the sample farmers and produce listings so product pages look complete.
    """
    close_at_end = False
    try:
        if conn is None:
            conn = get_db()
            close_at_end = True
        cursor = conn.cursor()

        cursor.execute("SELECT COUNT(*) FROM buyer_reviews WHERE product_photo IS NOT NULL")
        has_seeds = cursor.fetchone()[0] > 0
        if not has_seeds:
            reviews_seed = [
                # 1. Selvi Shanmugam (farmer_id=3) - Tomatoes
                (6, 3, 1, 'Saravana Bhavan Procurement', 'Selvi Shanmugam', 'Krishnagiri Hybrid Country Tomatoes', 5.0, 5.0, 5.0, 5.0, 5.0, 5.0,
                 'Outstanding freshness! Tomatoes were firm, deep red, and perfect for our daily restaurant kitchen batches. Farmgate pickup in Rayakottai was smooth and on time.',
                 'tomatoes.jpg', 'tomatoes.jpg', '2026-11-18 10:30:00'),
                (7, 3, 1, 'Nilgiris Fresh Mart', 'Selvi Shanmugam', 'Krishnagiri Hybrid Country Tomatoes', 5.0, 5.0, 5.0, 4.0, 5.0, 5.0,
                 'Inspected the harvest crates at the farm; zero damage or overripe fruit. Farmer Selvi was polite and helpful. Excellent shelf life in our retail displays.',
                 'tomatoes.jpg', 'tomatoes.jpg', '2026-11-19 14:15:00'),

                # 2. Muthuvel Karuppan (farmer_id=2) - Shallots / Small Onions
                (8, 2, 2, 'Aachi Masala Foods', 'Muthuvel Karuppan', 'Dindigul Bellary Small Onions (Shallots / Chinna Vengayam)', 5.0, 5.0, 5.0, 5.0, 4.0, 5.0,
                 'Finest quality shallots! Very dry skin, no fungal decay, pungent and authentic flavor. Ottanchathiram direct meeting was professional and straightforward.',
                 'onions.jpg', 'onions.jpg', '2026-11-17 11:00:00'),
                (9, 2, 2, 'Anjappar Chettinad Kitchens', 'Muthuvel Karuppan', 'Dindigul Bellary Small Onions (Shallots / Chinna Vengayam)', 4.0, 4.0, 5.0, 4.0, 4.0, 4.0,
                 'Very good quality small onions. Sizing was uniform and delivery dispatch was completed as agreed.',
                 None, 'onions.jpg', '2026-11-20 09:45:00'),

                # 3. Ramanathan K. (farmer_id=4) - Ooty Carrots
                (6, 4, 3, 'Saravana Bhavan Procurement', 'Ramanathan K.', 'Ooty Mountain Crispy Carrots', 5.0, 5.0, 5.0, 5.0, 5.0, 5.0,
                 'Exceptionally sweet, crunchy mountain carrots. Cleaned and packed in pristine crates. Delivered straight from Ketti Valley with maximum freshness.',
                 'carrots.jpg', 'carrots.jpg', '2026-11-21 16:20:00'),

                # 4. Kandasamy P. (farmer_id=5) - Tender Coconuts
                (7, 5, 4, 'Nilgiris Fresh Mart', 'Kandasamy P.', 'Pollachi Grade-A Tender Coconuts (Elaneer)', 5.0, 5.0, 5.0, 5.0, 5.0, 5.0,
                 'Sweetest tender water coconuts in Tamil Nadu. High volume of refreshing water and thick pulp. Sold out within two days at our Coimbatore branches!',
                 'coconuts.jpg', 'coconuts.jpg', '2026-11-22 13:10:00')
            ]

            for rev in reviews_seed:
                cursor.execute("""
                    INSERT INTO buyer_reviews (
                        buyer_id, farmer_id, product_id, buyer_name, farmer_name, product_name,
                        rating, quality_rating, freshness_rating, communication_rating, price_rating, overall_rating,
                        comment, review_photo, product_photo, is_verified_purchase, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                """, rev)

        # Recalculate seller ratings for seeded farmers
        for fid in [2, 3, 4, 5]:
            cursor.execute("SELECT COUNT(*), AVG(rating) FROM buyer_reviews WHERE farmer_id = ?", (fid,))
            c_row = cursor.fetchone()
            tot = c_row[0] or 0
            avg = round(float(c_row[1] or 0.0), 2)
            cursor.execute("UPDATE users SET seller_rating = ?, total_reviews = ? WHERE id = ?", (avg, tot, fid))

        # Ensure farmers 2 and 3 have at least 2 distinct products reviewed for clear product-wise breakdown
        cursor.execute("SELECT COUNT(DISTINCT product_name) FROM buyer_reviews WHERE farmer_id = 3")
        f3_cnt = cursor.fetchone()[0] or 0
        if f3_cnt < 2:
            extra_seeds = [
                (8, 3, 6, 'Aachi Masala Foods', 'Selvi Shanmugam', 'Thanjavur Ponni Raw Rice (Deluxe Harvest)', 5.0, 5.0, 5.0, 4.5, 5.0, 5.0,
                 'Top quality aged Ponni rice. Perfect grain length, zero impurities or broken grains. Directly loaded onto our transport vehicle.',
                 'tomatoes.jpg', 'rice.jpg', '2026-11-20 17:30:00'),
                (6, 2, 7, 'Saravana Bhavan Procurement', 'Muthuvel Karuppan', 'Ottanchathiram Fresh Green Chillies', 5.0, 5.0, 5.0, 5.0, 5.0, 5.0,
                 'Crisp, pungent, and freshly picked green chillies. Very minimal sorting required. We will order continuously!',
                 'onions.jpg', 'chillies.jpg', '2026-11-21 14:00:00')
            ]
            for rev in extra_seeds:
                cursor.execute("""
                    INSERT INTO buyer_reviews (
                        buyer_id, farmer_id, product_id, buyer_name, farmer_name, product_name,
                        rating, quality_rating, freshness_rating, communication_rating, price_rating, overall_rating,
                        comment, review_photo, product_photo, is_verified_purchase, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                """, rev)
            for fid in [2, 3]:
                cursor.execute("SELECT COUNT(*), AVG(rating) FROM buyer_reviews WHERE farmer_id = ?", (fid,))
                c_row = cursor.fetchone()
                tot = c_row[0] or 0
                avg = round(float(c_row[1] or 0.0), 2)
                cursor.execute("UPDATE users SET seller_rating = ?, total_reviews = ? WHERE id = ?", (avg, tot, fid))

        conn.commit()
        if close_at_end:
            conn.close()
    except Exception as e:
        print(f"Error seeding sample buyer reviews: {e}")

def seed_expanded_rescue_products(conn=None):
    """
    Seed and synchronize all 30 distinct agricultural rescue products covering:
    - Fresh Vegetables (12): Tomato, Onion, Potato, Carrot, Cabbage, Cauliflower,
                            Brinjal, Green Chilli, Lady's Finger, Beans, Drumstick, Beetroot
    - Fresh Fruits (10): Banana, Mango, Apple, Orange, Papaya, Watermelon, Guava,
                        Pineapple, Grapes, Pomegranate
    - Other Farm Products (8): Coconut, Groundnut, Rice, Maize, Wheat, Green Leaves,
                              Coriander Leaves, Curry Leaves
    All with high-res matching images, genuine farmer details, verified badges,
    and valid future expiry dates.
    """
    from datetime import date, timedelta
    close_at_end = False
    try:
        if conn is None:
            conn = get_db()
            close_at_end = True
        cursor = conn.cursor()

        # 1. Ensure core farmers are verified sellers
        cursor.execute("""
            UPDATE users
            SET is_verified_seller = 1,
                verification_status = 'Verified'
            WHERE id IN (2, 3, 4, 5)
        """)

        today = date.today()
        h_date = (today - timedelta(days=1)).strftime('%Y-%m-%d')
        exp_date = (today + timedelta(days=25)).strftime('%Y-%m-%d')
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        # 30 Curated agricultural products with realistic prices & details
        catalog = [
            # --- FRESH VEGETABLES (12) ---
            {
                'name': 'Krishnagiri Hybrid Country Tomatoes',
                'category': 'Vegetables',
                'photo': 'tomatoes.jpg',
                'farmer_id': 2, 'farmer_name': 'Muthuvel Karuppan', 'phone': '9842112345',
                'location': 'Rayakottai Road, Krishnagiri', 'district': 'Krishnagiri', 'pin': '635001',
                'orig_price': 28.0, 'rescue_price': 18.0, 'qty': 500.0,
                'grade': 'Grade A (AI Inspected)',
                'desc': 'Naturally ripened farm-fresh country tomatoes. Juicy and firm texture, ideal for commercial kitchens, sauces, and retail sale. Rescued directly from post-harvest surplus.'
            },
            {
                'name': 'Dindigul Bellary Small Onions (Shallots / Chinna Vengayam)',
                'category': 'Vegetables',
                'photo': 'onions.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Ottanchathiram Farm Valley', 'district': 'Dindigul', 'pin': '624619',
                'orig_price': 65.0, 'rescue_price': 42.0, 'qty': 450.0,
                'grade': 'Grade A (Export Surplus)',
                'desc': 'Crisp, pungent small onions harvested in Dindigul farm belts. Cleaned, dried outer skin, long shelf life. Premium culinary grade offered at rescue price.'
            },
            {
                'name': 'Ooty Mountain Crispy Potatoes',
                'category': 'Vegetables',
                'photo': 'potatoes.jpg',
                'farmer_id': 4, 'farmer_name': 'Ramanathan K.', 'phone': '9789012345',
                'location': 'Ketti Valley', 'district': 'Nilgiris', 'pin': '643215',
                'orig_price': 45.0, 'rescue_price': 30.0, 'qty': 600.0,
                'grade': 'Grade A',
                'desc': 'High-altitude mountain grown potatoes from Ooty. Firm texture, low moisture, superior cooking quality for frying, curries, and bulk food services.'
            },
            {
                'name': 'Ooty Mountain Crispy Carrots',
                'category': 'Vegetables',
                'photo': 'carrots.jpg',
                'farmer_id': 4, 'farmer_name': 'Ramanathan K.', 'phone': '9789012345',
                'location': 'Kotagiri Hillside', 'district': 'Nilgiris', 'pin': '643217',
                'orig_price': 50.0, 'rescue_price': 35.0, 'qty': 350.0,
                'grade': 'Grade A (AI Inspected)',
                'desc': 'Crunchy, deep-orange Nilgiris carrots packed with sweetness and vitamins. Freshly washed, graded, and packed at farmgate to prevent transit loss.'
            },
            {
                'name': 'Fresh Green Field Cabbage',
                'category': 'Vegetables',
                'photo': 'cabbage.jpg',
                'farmer_id': 2, 'farmer_name': 'Muthuvel Karuppan', 'phone': '9842112345',
                'location': 'Thally Agro Valley', 'district': 'Krishnagiri', 'pin': '635118',
                'orig_price': 25.0, 'rescue_price': 15.0, 'qty': 400.0,
                'grade': 'Grade A',
                'desc': 'Tight, dense green cabbage heads harvested early morning. Pure, crisp leaves with no pesticide residues. Ideal for hotels, hostels, and food vendors.'
            },
            {
                'name': 'Crisp Snowball Cauliflower',
                'category': 'Vegetables',
                'photo': 'cauliflower.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Oddanchatram Foothills', 'district': 'Dindigul', 'pin': '624619',
                'orig_price': 40.0, 'rescue_price': 26.0, 'qty': 300.0,
                'grade': 'Grade A',
                'desc': 'Compact, immaculate white florets with vibrant green outer protection leaves. Surplus harvest rescued to ensure immediate consumption while fresh.'
            },
            {
                'name': 'Country Purple Brinjal (Kathirikai)',
                'category': 'Vegetables',
                'photo': 'brinjal.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Alanganallur Greenfields', 'district': 'Madurai', 'pin': '625501',
                'orig_price': 38.0, 'rescue_price': 24.0, 'qty': 280.0,
                'grade': 'Grade A',
                'desc': 'Tender, seedless purple brinjals with glossy skin. High cooking yield and authentic traditional taste. Direct farmgate pickup available.'
            },
            {
                'name': 'Ottanchathiram Fresh Green Chillies',
                'category': 'Vegetables',
                'photo': 'chillies.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Ottanchathiram Market Hub', 'district': 'Dindigul', 'pin': '624619',
                'orig_price': 45.0, 'rescue_price': 28.0, 'qty': 220.0,
                'grade': 'Grade A',
                'desc': 'Pungent, vibrant spicy green chillies. Plucked within 24 hours to preserve moisture and heat level. Suitable for spice extractors and wholesale markets.'
            },
            {
                'name': 'Tender Lady\'s Finger (Okra / Vendakkai)',
                'category': 'Vegetables',
                'photo': 'ladysfinger.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Bhavani Riverside Farms', 'district': 'Erode', 'pin': '638301',
                'orig_price': 42.0, 'rescue_price': 26.0, 'qty': 250.0,
                'grade': 'Grade A',
                'desc': 'Snappy, fiber-free tender okras. Uniform medium size, rich green color, perfect for south Indian culinary recipes and bulk catering.'
            },
            {
                'name': 'French Green Cluster Beans',
                'category': 'Vegetables',
                'photo': 'beans.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Kodaikanal Valley Farms', 'district': 'Dindigul', 'pin': '624101',
                'orig_price': 55.0, 'rescue_price': 36.0, 'qty': 260.0,
                'grade': 'Grade A (AI Inspected)',
                'desc': 'Stringless, succulent French green beans. High crunch and crispness, harvested at early maturity to guarantee sweetness and tenderness.'
            },
            {
                'name': 'Muringai Hybrid Fresh Drumsticks',
                'category': 'Vegetables',
                'photo': 'drumstick.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Dharapuram Riverbank', 'district': 'Tirupur', 'pin': '638656',
                'orig_price': 60.0, 'rescue_price': 38.0, 'qty': 320.0,
                'grade': 'Grade A',
                'desc': 'Pulp-rich, tender drumsticks with soft edible seeds. Famous Kongu-belt variety offering rich iron and aroma for sambar and soups.'
            },
            {
                'name': 'Ooty Crimson Sweet Beetroot',
                'category': 'Vegetables',
                'photo': 'beetroot.jpg',
                'farmer_id': 4, 'farmer_name': 'Ramanathan K.', 'phone': '9789012345',
                'location': 'Coonoor Hill Station', 'district': 'Nilgiris', 'pin': '643101',
                'orig_price': 48.0, 'rescue_price': 30.0, 'qty': 310.0,
                'grade': 'Grade A',
                'desc': 'Deep-red, round table beetroots cultivated in cool mountain climates. Rich in natural sweetness and nitrates, harvested with foliage intact.'
            },

            # --- FRESH FRUITS (10) ---
            {
                'name': 'G9 Grand Naine Cavendish Bananas',
                'category': 'Fruits',
                'photo': 'banana.jpg',
                'farmer_id': 2, 'farmer_name': 'Muthuvel Karuppan', 'phone': '9842112345',
                'location': 'Thottiyam Riverbank', 'district': 'Tiruchirappalli', 'pin': '621215',
                'orig_price': 35.0, 'rescue_price': 22.0, 'qty': 800.0,
                'grade': 'Grade A (Naturally Ripened)',
                'desc': 'Golden yellow, chemical-free Cavendish bananas. Smooth creamy texture, natural ripening in farm chambers, zero calcium carbide.'
            },
            {
                'name': 'Alphonso & Banganapalli Sweet Mangoes',
                'category': 'Fruits',
                'photo': 'mango.jpg',
                'farmer_id': 2, 'farmer_name': 'Muthuvel Karuppan', 'phone': '9842112345',
                'location': 'Pochampalli Orchard Belts', 'district': 'Krishnagiri', 'pin': '635206',
                'orig_price': 120.0, 'rescue_price': 75.0, 'qty': 550.0,
                'grade': 'Grade A (Export Grade)',
                'desc': 'Sun-ripened orchard mangoes with aromatic fragrance and thick sweet pulp. Tree-ripened surplus rescued directly for juice processors and retail.'
            },
            {
                'name': 'Fresh Crisp Royal Gala Apples',
                'category': 'Fruits',
                'photo': 'apple.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Kodaikanal Hill Orchards', 'district': 'Dindigul', 'pin': '624101',
                'orig_price': 160.0, 'rescue_price': 110.0, 'qty': 400.0,
                'grade': 'Grade A',
                'desc': 'Crunchy, aromatic red apples with thin skin and refreshing sweet-tart balance. Mountain orchard harvest offered at significant rescue savings.'
            },
            {
                'name': 'Nagpur Sweet Mandarin Oranges',
                'category': 'Fruits',
                'photo': 'orange.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Periyakulam Foothills', 'district': 'Theni', 'pin': '625601',
                'orig_price': 80.0, 'rescue_price': 52.0, 'qty': 480.0,
                'grade': 'Grade A',
                'desc': 'Juice-rich, easily peeled mandarin oranges. Packed with vitamin C and refreshing citrus oils. Ideal for fresh juice stalls and fruit retailers.'
            },
            {
                'name': 'Red Lady Hybrid Sweet Papaya',
                'category': 'Fruits',
                'photo': 'papaya.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Sathyamangalam Agro Tract', 'district': 'Erode', 'pin': '638401',
                'orig_price': 35.0, 'rescue_price': 20.0, 'qty': 650.0,
                'grade': 'Grade A',
                'desc': 'Thick reddish-orange sweet flesh with high brix sweetness index. Rescued from farm to reduce transit overripening; ready for immediate table serving.'
            },
            {
                'name': 'Kiran Dark Green Sugar Watermelon',
                'category': 'Fruits',
                'photo': 'watermelon.jpg',
                'farmer_id': 2, 'farmer_name': 'Muthuvel Karuppan', 'phone': '9842112345',
                'location': 'Tindivanam Coastal Plains', 'district': 'Villupuram', 'pin': '604001',
                'orig_price': 22.0, 'rescue_price': 13.0, 'qty': 1200.0,
                'grade': 'Grade A',
                'desc': 'Ultra-juicy, seed-sparse red watermelons with thin rind. High hydration fruit harvested at peak sweetness for supermarkets and juice bars.'
            },
            {
                'name': 'Taiwan Pink Crisp Guava (Koyya)',
                'category': 'Fruits',
                'photo': 'guava.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Ayakudi Guava Capital', 'district': 'Dindigul', 'pin': '624613',
                'orig_price': 60.0, 'rescue_price': 38.0, 'qty': 380.0,
                'grade': 'Grade A',
                'desc': 'Famous Ayakudi pink guavas with edible seeds, crispy texture, and rich guava fragrance. Hand-picked and sorted to prevent bruising.'
            },
            {
                'name': 'Mauritius Golden Queen Pineapple',
                'category': 'Fruits',
                'photo': 'pineapple.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Cumbum Valley', 'district': 'Theni', 'pin': '625516',
                'orig_price': 50.0, 'rescue_price': 32.0, 'qty': 420.0,
                'grade': 'Grade A',
                'desc': 'Honey-sweet golden pineapples with aromatic core. Hand harvested at 80% ripeness for extended shelf life and superb juicing performance.'
            },
            {
                'name': 'Paneer Black Seeded Grapes (Cumbum Famous)',
                'category': 'Fruits',
                'photo': 'grapes.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Cumbum Grape Valley', 'district': 'Theni', 'pin': '625516',
                'orig_price': 70.0, 'rescue_price': 45.0, 'qty': 360.0,
                'grade': 'Grade A (GI Tag Variety)',
                'desc': 'GI tagged Cumbum valley Paneer grapes. High natural sugar, juicy pulpy flesh, and authentic rustic grape aroma prized across Tamil Nadu.'
            },
            {
                'name': 'Bhagwa Ruby Red Pomegranate',
                'category': 'Fruits',
                'photo': 'pomegranate.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Dharapuram Dry Orchards', 'district': 'Tirupur', 'pin': '638656',
                'orig_price': 140.0, 'rescue_price': 92.0, 'qty': 320.0,
                'grade': 'Grade A',
                'desc': 'Glossy red rind containing soft, dark ruby arils. Sweet juice profile with low tannin bitterness. Superb antioxidant powerhouse rescued at farmgate.'
            },

            # --- OTHER FARM PRODUCTS (8) ---
            {
                'name': 'Pollachi Grade-A Tender Coconuts (Elaneer)',
                'category': 'Other Agricultural Products',
                'photo': 'coconuts.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Anamalai Grove Estates', 'district': 'Coimbatore', 'pin': '642104',
                'orig_price': 48.0, 'rescue_price': 32.0, 'qty': 1500.0,
                'grade': 'Grade A',
                'desc': 'Sweet mineral-rich coconut water and tender pulp from Pollachi coconut groves. Harvested straight from tree crowns, zero chemical treatment.'
            },
            {
                'name': 'Dharmapuri Pod Groundnuts (Peanuts)',
                'category': 'Other Agricultural Products',
                'photo': 'groundnut.jpg',
                'farmer_id': 2, 'farmer_name': 'Muthuvel Karuppan', 'phone': '9842112345',
                'location': 'Harur Drylands', 'district': 'Dharmapuri', 'pin': '636903',
                'orig_price': 85.0, 'rescue_price': 58.0, 'qty': 500.0,
                'grade': 'Grade A (Sun Dried)',
                'desc': 'Two-kernel full pods with thin shell and high oil recovery. Sun-dried thoroughly on farm thresholds to prevent aflatoxin and moisture rot.'
            },
            {
                'name': 'Thanjavur Ponni Raw Rice (Deluxe Harvest)',
                'category': 'Grains',
                'photo': 'rice.jpg',
                'farmer_id': 4, 'farmer_name': 'Ramanathan K.', 'phone': '9789012345',
                'location': 'Cauvery Delta Agro Fields', 'district': 'Thanjavur', 'pin': '613001',
                'orig_price': 65.0, 'rescue_price': 45.0, 'qty': 1000.0,
                'grade': 'Grade A (Single Origin)',
                'desc': 'Traditional Ponni paddy harvested from Cauvery delta soil. Polished cleanly, slender long grains, non-sticky cooking outcome.'
            },
            {
                'name': 'Yellow Hybrid Corn / Feed Maize',
                'category': 'Grains',
                'photo': 'maize.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Udumalaipettai Agro Belts', 'district': 'Tirupur', 'pin': '642126',
                'orig_price': 32.0, 'rescue_price': 21.0, 'qty': 750.0,
                'grade': 'Grade A',
                'desc': 'Sun-dried whole yellow corn kernels. High starch content, cleaned of dust and chaff, perfect for food starch, poultry feed, and milling.'
            },
            {
                'name': 'Farmgate Golden Durum Wheat Grain',
                'category': 'Grains',
                'photo': 'wheat.jpg',
                'farmer_id': 2, 'farmer_name': 'Muthuvel Karuppan', 'phone': '9842112345',
                'location': 'Hosur Plateau Farms', 'district': 'Krishnagiri', 'pin': '635109',
                'orig_price': 38.0, 'rescue_price': 26.0, 'qty': 600.0,
                'grade': 'Grade A',
                'desc': 'Hard amber durum wheat grains with high gluten and protein index. Machine-cleaned and bagged for wholesale flour mills and bakers.'
            },
            {
                'name': 'Fresh Farm Spinach & Green Amaranth (Keerai)',
                'category': 'Leafy Vegetables',
                'photo': 'green_leaves.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Madurai South Greenbelts', 'district': 'Madurai', 'pin': '625001',
                'orig_price': 30.0, 'rescue_price': 18.0, 'qty': 200.0,
                'grade': 'Grade A',
                'desc': 'Pristine iron-rich green leaves harvested at sunrise. Free from wilt and stem rot, wrapped in moist farm jute sacks for farmgate pickup.'
            },
            {
                'name': 'Fragrant Country Coriander (Kothamalli)',
                'category': 'Leafy Vegetables',
                'photo': 'coriander.jpg',
                'farmer_id': 3, 'farmer_name': 'Selvi Shanmugam', 'phone': '9876543210',
                'location': 'Ottanchathiram Veg Belts', 'district': 'Dindigul', 'pin': '624619',
                'orig_price': 40.0, 'rescue_price': 22.0, 'qty': 180.0,
                'grade': 'Grade A',
                'desc': 'Intensely fragrant country variety coriander with thin stems and lush green leaves. Kept cold at farm gate to prevent wilting.'
            },
            {
                'name': 'Kariveppilai Dark Green Curry Leaves',
                'category': 'Leafy Vegetables',
                'photo': 'curry_leaves.jpg',
                'farmer_id': 5, 'farmer_name': 'Kandasamy P.', 'phone': '9488123456',
                'location': 'Mettupalayam Foot Plains', 'district': 'Coimbatore', 'pin': '641301',
                'orig_price': 45.0, 'rescue_price': 25.0, 'qty': 220.0,
                'grade': 'Grade A',
                'desc': 'Dark green aromatic curry leaves directly from Mettupalayam agro plantations. Thick pungent leaves packed with natural essential oils.'
            }
        ]

        for p in catalog:
            disc_pct = round(((p['orig_price'] - p['rescue_price']) / p['orig_price']) * 100, 1)

            # Check if this rescue product is already in database (by product_name or photo)
            cursor.execute("SELECT id, listing_id FROM rescue_products WHERE product_name = ? OR photo = ?", (p['name'], p['photo']))
            existing = cursor.fetchone()

            if existing:
                rp_id = existing[0]
                lst_id = existing[1]
                # Update existing item to ensure valid active status, quantities, and freshness
                cursor.execute("""
                    UPDATE rescue_products
                    SET product_name = ?,
                        category = ?,
                        photo = ?,
                        quantity = ?,
                        initial_quantity = ?,
                        original_price = ?,
                        rescue_price = ?,
                        discount_percent = ?,
                        quality_grade = ?,
                        harvest_date = ?,
                        expiry_date = ?,
                        farm_location = ?,
                        district = ?,
                        pin_code = ?,
                        farmer_name = ?,
                        farmer_phone = ?,
                        whatsapp_number = ?,
                        description = ?,
                        status = 'Available',
                        updated_at = ?
                    WHERE id = ?
                """, (
                    p['name'], p['category'], p['photo'], p['qty'], p['qty'],
                    p['orig_price'], p['rescue_price'], disc_pct, p['grade'],
                    h_date, exp_date, p['location'], p['district'], p['pin'],
                    p['farmer_name'], p['phone'], p['phone'], p['desc'],
                    now_str, rp_id
                ))

                if lst_id:
                    cursor.execute("""
                        UPDATE listings
                        SET crop_name = ?,
                            category = ?,
                            photo = ?,
                            quantity = ?,
                            price_per_unit = ?,
                            original_price = ?,
                            status = 'Available',
                            updated_at = ?
                        WHERE id = ?
                    """, (p['name'], p['category'], p['photo'], p['qty'], p['rescue_price'], p['orig_price'], now_str, lst_id))
            else:
                # 1. Insert into listings table for platform-wide compatibility & checkout
                cursor.execute("""
                    INSERT INTO listings (
                        farmer_id, crop_name, category, photo, quantity, unit,
                        price_per_unit, original_price, harvest_date, estimated_freshness_date,
                        village_town, district, pin_code, farmer_name, farmer_phone,
                        whatsapp_number, description, quality_grade, urgency_level,
                        status, rescued_from_waste, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Normal', 'Available', 0, ?, ?)
                """, (
                    p['farmer_id'], p['name'], p['category'], p['photo'], p['qty'],
                    p['rescue_price'], p['orig_price'], h_date, exp_date,
                    p['location'], p['district'], p['pin'], p['farmer_name'], p['phone'],
                    p['phone'], p['desc'], p['grade'], now_str, now_str
                ))
                new_listing_id = cursor.lastrowid

                # 2. Insert into rescue_products shared marketplace table
                cursor.execute("""
                    INSERT INTO rescue_products (
                        farmer_id, listing_id, product_name, category, photo, additional_photos,
                        quantity, initial_quantity, unit, original_price, rescue_price,
                        discount_percent, quality_grade, harvest_date, expiry_date,
                        farm_location, district, pin_code, farmer_name, farmer_phone,
                        whatsapp_number, description, status, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, '[]', ?, ?, 'kg', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available', ?, ?)
                """, (
                    p['farmer_id'], new_listing_id, p['name'], p['category'], p['photo'],
                    p['qty'], p['qty'], p['orig_price'], p['rescue_price'],
                    disc_pct, p['grade'], h_date, exp_date,
                    p['location'], p['district'], p['pin'], p['farmer_name'], p['phone'],
                    p['phone'], p['desc'], now_str, now_str
                ))

        conn.commit()
        if close_at_end:
            conn.close()
        print(f"Successfully synchronized {len(catalog)} expanded agricultural rescue products.")
    except Exception as e:
        print(f"Error seeding expanded rescue products: {e}")

def resolve_crop_photo(crop_name, category=''):
    """
    Map any produce/crop name or category to its matching real local image in static/uploads/.
    Guarantees every Urgent Rescue & Marketplace card displays a real agricultural product image.
    """
    name = (crop_name or '').strip().lower()
    cat = (category or '').strip().lower()

    keyword_map = [
        (('shallot', 'small onion', 'chinna vengayam'), 'shallots.jpg'),
        (('onion', 'vengayam'), 'onions.jpg'),
        (('tomato', 'thakkali'), 'tomatoes.jpg'),
        (('potato', 'urulaikizhangu'), 'potatoes.jpg'),
        (('carrot',), 'carrots.jpg'),
        (('cauliflower',), 'cauliflower.jpg'),
        (('cabbage', 'muttaikose'), 'cabbage.jpg'),
        (('brinjal', 'eggplant', 'kathirikai'), 'brinjal.jpg'),
        (('chilli', 'chili', 'milagai', 'pepper'), 'chillies.jpg'),
        (('lady', 'okra', 'vendakkai'), 'ladysfinger.jpg'),
        (('bean',), 'beans.jpg'),
        (('drumstick', 'murungakkai', 'muringai'), 'drumstick.jpg'),
        (('beetroot', 'beet'), 'beetroot.jpg'),
        (('banana', 'vazhai', 'cavendish'), 'banana.jpg'),
        (('mango', 'alphonso', 'banganapalli'), 'mango.jpg'),
        (('apple',), 'apple.jpg'),
        (('orange', 'mandarin'), 'orange.jpg'),
        (('papaya',), 'papaya.jpg'),
        (('watermelon',), 'watermelon.jpg'),
        (('guava', 'koyya'), 'guava.jpg'),
        (('pineapple',), 'pineapple.jpg'),
        (('grape',), 'grapes.jpg'),
        (('pomegranate', 'bhagwa'), 'pomegranate.jpg'),
        (('coconut', 'elaneer'), 'coconuts.jpg'),
        (('groundnut', 'peanut'), 'groundnut.jpg'),
        (('rice', 'ponni', 'paddy'), 'rice.jpg'),
        (('maize', 'corn'), 'maize.jpg'),
        (('wheat', 'durum'), 'wheat.jpg'),
        (('coriander', 'kothamalli'), 'coriander.jpg'),
        (('curry', 'kariveppilai'), 'curry_leaves.jpg'),
        (('spinach', 'amaranth', 'keerai', 'green leaves', 'leafy'), 'green_leaves.jpg'),
        (('jasmine', 'malli', 'flower'), 'jasmine.jpg'),
    ]

    for keywords, filename in keyword_map:
        if any(k in name for k in keywords):
            return filename

    if 'fruit' in cat:
        return 'mango.jpg'
    if 'flower' in cat:
        return 'jasmine.jpg'
    if 'grain' in cat or 'pulse' in cat:
        return 'rice.jpg'
    return 'tomatoes.jpg'

def sync_urgent_rescue_real_images(conn=None):
    """
    1. Clean up unreferenced automated test spam listings (photo-less duplicates).
    2. Guarantee every listing & rescue product has a real local produce image in static/uploads/.
    3. Mark perishable real-image Tamil Nadu farm harvests as 'Urgent Sale' with rescue discounts
       so Urgent Harvest Rescue always showcases rich, real-photo agricultural produce.
    """
    close_at_end = False
    if conn is None:
        conn = get_db()
        close_at_end = True

    try:
        cursor = conn.cursor()
        uploads_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'static', 'uploads')
        existing_files = set(os.listdir(uploads_dir)) if os.path.isdir(uploads_dir) else set()
        now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

        # 1. Clean unreferenced test spam listings so Urgent Rescue never shows duplicate photo-less test data
        cursor.execute("""
            SELECT id, crop_name, category FROM listings
            WHERE (crop_name = 'Ponni Rice Harvest' AND farmer_name = 'Farmer Test')
               OR (crop_name = 'Organic Farm Bell Peppers' AND (photo IS NULL OR photo = ''))
        """)
        spam_rows = cursor.fetchall()
        if spam_rows:
            referenced = set()
            for tbl, col in (('enquiries', 'listing_id'), ('payments', 'listing_id'), ('direct_meetings', 'listing_id'), ('rescue_products', 'listing_id')):
                try:
                    cursor.execute(f"SELECT DISTINCT {col} FROM {tbl} WHERE {col} IS NOT NULL")
                    for r in cursor.fetchall():
                        referenced.add(r[0])
                except Exception:
                    pass

            for sr in spam_rows:
                sid = sr[0]
                if sid not in referenced:
                    cursor.execute("DELETE FROM listings WHERE id = ?", (sid,))
                else:
                    fallback_img = resolve_crop_photo(sr[1], sr[2])
                    cursor.execute("""
                        UPDATE listings
                        SET status = 'Sold',
                            photo = COALESCE(NULLIF(photo, ''), ?),
                            updated_at = ?
                        WHERE id = ?
                    """, (fallback_img, now_str, sid))

        # 2. Backfill real produce photos on any listing with missing/broken photo
        cursor.execute("SELECT id, crop_name, category, photo FROM listings")
        for row in cursor.fetchall():
            lid, cname, cat, photo = row[0], row[1], row[2], row[3]
            if not photo or (existing_files and photo not in existing_files):
                real_photo = resolve_crop_photo(cname, cat)
                cursor.execute("UPDATE listings SET photo = ?, updated_at = ? WHERE id = ?", (real_photo, now_str, lid))

        # Also backfill any rescue_products missing a real photo
        try:
            cursor.execute("SELECT id, product_name, category, photo FROM rescue_products")
            for row in cursor.fetchall():
                pid, pname, cat, photo = row[0], row[1], row[2], row[3]
                if not photo or (existing_files and photo not in existing_files):
                    real_photo = resolve_crop_photo(pname, cat)
                    cursor.execute("UPDATE rescue_products SET photo = ?, updated_at = ? WHERE id = ?", (real_photo, now_str, pid))
        except Exception:
            pass

        # 3. Promote high-priority perishable real-image crops into 'Urgent Sale' with rescue discounts
        urgent_crop_keywords = (
            'tomato', 'shallot', 'onion', 'carrot', 'cauliflower', 'brinjal',
            'chilli', 'lady', 'okra', 'bean', 'drumstick', 'beetroot',
            'cabbage', 'spinach', 'coriander', 'curry', 'mango', 'banana',
            'watermelon', 'papaya', 'guava', 'grape', 'pomegranate',
            'pineapple', 'orange', 'coconut', 'jasmine', 'apple'
        )
        cursor.execute("SELECT id, crop_name, category, price_per_unit, original_price, photo, urgency_level FROM listings WHERE status = 'Available'")
        urgent_updated = 0
        for row in cursor.fetchall():
            lid, cname, cat, price, orig_price, photo, urg = row[0], row[1], row[2], float(row[3] or 20), row[4], row[5], row[6]
            low = (cname or '').lower()
            if any(k in low for k in urgent_crop_keywords):
                # Ensure realistic original_price > price_per_unit for visible rescue savings
                new_orig = float(orig_price) if (orig_price and float(orig_price) > price) else round(price * 1.38, 0)
                real_photo = photo if (photo and (not existing_files or photo in existing_files)) else resolve_crop_photo(cname, cat)
                cursor.execute("""
                    UPDATE listings
                    SET urgency_level = 'Urgent Sale',
                        original_price = ?,
                        photo = ?,
                        updated_at = ?
                    WHERE id = ?
                """, (new_orig, real_photo, now_str, lid))
                urgent_updated += 1

        conn.commit()
        if close_at_end:
            conn.close()
        print(f"Synchronized {urgent_updated} real-image Urgent Rescue products.")
    except Exception as e:
        print(f"Urgent rescue image sync notice: {e}")
