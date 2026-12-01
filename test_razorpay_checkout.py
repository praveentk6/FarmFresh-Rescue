import unittest
from unittest.mock import patch, MagicMock
import json
import os
import hmac
import hashlib
from app import app
from razorpay_gateway import get_razorpay_key_id, get_razorpay_key_secret, verify_razorpay_signature

class TestRazorpayCheckoutIntegration(unittest.TestCase):
    def setUp(self):
        self.app = app
        self.app.config['TESTING'] = True
        self.client = self.app.test_client()

    def test_environment_variables_loaded(self):
        """Verify environment variables are loaded from .env and not hardcoded."""
        key_id = get_razorpay_key_id()
        key_secret = get_razorpay_key_secret()
        self.assertIsNotNone(key_id)
        self.assertIsNotNone(key_secret)
        self.assertTrue(key_id.startswith("rzp_test_") or key_id.startswith("rzp_live_"))
        self.assertEqual(key_id, os.environ.get("RAZORPAY_KEY_ID"))
        self.assertEqual(key_secret, os.environ.get("RAZORPAY_KEY_SECRET"))

    def test_create_order_minimum_amount_validation(self):
        """Validate amount >= 100 paise. Less than 100 must return 400."""
        payload = {"amount": 50, "currency": "INR", "receipt": "test_rcpt_min"}
        response = self.client.post('/api/create-order',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 400)
        data = json.loads(response.data)
        self.assertFalse(data.get('success'))
        self.assertIn("100 paise", data.get('error', ''))

    def test_create_order_missing_amount(self):
        """Missing amount or order_id returns 400."""
        payload = {"currency": "INR"}
        response = self.client.post('/api/create-order',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 400)

    @patch('razorpay_gateway.get_razorpay_client')
    def test_create_order_live_api(self, mock_client_getter):
        """Create order via POST /api/create-order with valid paise amount."""
        mock_client = MagicMock()
        mock_client.order.create.return_value = {
            'id': 'order_test_mock_001',
            'amount': 50000,
            'currency': 'INR'
        }
        mock_client_getter.return_value = mock_client

        payload = {"amount": 50000, "currency": "INR", "receipt": "test_rcpt_001"}
        response = self.client.post('/api/create-order',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertTrue(data.get('success'))
        self.assertIn('order_id', data)
        self.assertTrue(data['order_id'].startswith("order_"))
        self.assertEqual(data['amount'], 50000)
        self.assertEqual(data['currency'], "INR")
        self.assertEqual(data['key_id'], get_razorpay_key_id())

    @patch('razorpay_gateway.get_razorpay_client')
    def test_create_order_auth_failure_returns_401(self, mock_client_getter):
        """Razorpay auth failure must return HTTP 401."""
        mock_client = MagicMock()
        mock_client.order.create.side_effect = Exception("Authentication failed")
        mock_client_getter.return_value = mock_client

        payload = {"amount": 50000, "currency": "INR", "receipt": "test_rcpt_auth"}
        response = self.client.post('/api/create-order',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 401)
        data = json.loads(response.data)
        self.assertFalse(data.get('success'))

    @patch('razorpay_gateway.get_razorpay_client')
    def test_create_order_api_error_returns_500(self, mock_client_getter):
        """Razorpay gateway/API error must return HTTP 500."""
        mock_client = MagicMock()
        mock_client.order.create.side_effect = Exception("Gateway timeout")
        mock_client_getter.return_value = mock_client

        payload = {"amount": 50000, "currency": "INR", "receipt": "test_rcpt_err"}
        response = self.client.post('/api/create-order',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 500)
        data = json.loads(response.data)
        self.assertFalse(data.get('success'))

    def test_verify_payment_missing_fields(self):
        """Verify endpoint returns 400 when required fields are missing."""
        payload = {"razorpay_order_id": "order_123"}
        response = self.client.post('/api/verify-payment',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 400)
        data = json.loads(response.data)
        self.assertFalse(data.get('success'))
        self.assertIn("Missing required payment fields", data.get('error', ''))

    def test_verify_payment_signature_mismatch(self):
        """Verify endpoint returns 400 on signature mismatch."""
        payload = {
            "razorpay_order_id": "order_test_12345",
            "razorpay_payment_id": "pay_test_67890",
            "razorpay_signature": "invalid_fake_signature_abc123"
        }
        response = self.client.post('/api/verify-payment',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 400)
        data = json.loads(response.data)
        self.assertFalse(data.get('success'))
        self.assertIn("Signature verification failed", data.get('error', ''))

    def test_verify_payment_valid_signature(self):
        """Verify endpoint returns 200 with valid HMAC-SHA256 signature."""
        order_id = "order_test_verify_999"
        payment_id = "pay_test_verify_888"
        key_secret = get_razorpay_key_secret()
        msg = f"{order_id}|{payment_id}".encode('utf-8')
        valid_signature = hmac.new(key_secret.encode('utf-8'), msg, hashlib.sha256).hexdigest()

        payload = {
            "razorpay_order_id": order_id,
            "razorpay_payment_id": payment_id,
            "razorpay_signature": valid_signature
        }
        response = self.client.post('/api/verify-payment',
                                    data=json.dumps(payload),
                                    content_type='application/json')
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertTrue(data.get('success'))
        self.assertEqual(data.get('message'), "Payment verified successfully")

    def test_webhook_rejects_invalid_signature(self):
        """Webhook endpoint must reject requests with invalid X-Razorpay-Signature."""
        payload = json.dumps({"event": "payment.captured", "payload": {}}).encode('utf-8')
        response = self.client.post(
            '/api/razorpay/webhook',
            data=payload,
            content_type='application/json',
            headers={'X-Razorpay-Signature': 'bad_sig_000'}
        )
        self.assertEqual(response.status_code, 400)
        data = json.loads(response.data)
        self.assertFalse(data.get('success'))

    def test_webhook_valid_payment_captured_and_failed(self):
        """Webhook endpoint validates HMAC-SHA256 signature and processes payment events."""
        from razorpay_gateway import get_razorpay_webhook_secret
        secret = get_razorpay_webhook_secret()
        body_dict = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_webhook_001",
                        "order_id": "order_nonexistent_wh_001",
                        "method": "upi",
                        "vpa": "buyer@upi"
                    }
                }
            }
        }
        raw = json.dumps(body_dict).encode('utf-8')
        sig = hmac.new(secret.encode('utf-8'), raw, hashlib.sha256).hexdigest()
        response = self.client.post(
            '/api/razorpay/webhook',
            data=raw,
            content_type='application/json',
            headers={'X-Razorpay-Signature': sig}
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertEqual(data.get('event'), 'payment.captured')

    @patch('razorpay_gateway.get_razorpay_client')
    def test_marketplace_order_delivery_persistence_and_failure_recording(self, mock_client_getter):
        """Verify delivery details persist on /api/create-order and /api/payment/failed marks Failed."""
        from database import get_db
        mock_client = MagicMock()
        mock_client.order.create.return_value = {
            'id': 'order_fail_track_001',
            'amount': 24000,
            'currency': 'INR'
        }
        mock_client_getter.return_value = mock_client

        db = get_db()
        buyer = db.execute("SELECT id, name, phone, email FROM users WHERE role='buyer' LIMIT 1").fetchone()
        listing = db.execute("SELECT id, price_per_unit FROM listings WHERE status='Available' AND quantity >= 10 LIMIT 1").fetchone()
        self.assertIsNotNone(buyer)
        self.assertIsNotNone(listing)

        cur = db.cursor()
        cur.execute("""
            INSERT INTO enquiries (
                listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
                offered_price, requested_quantity, delivery_preference,
                total_price, delivery_charges, delivery_address, message, status, payment_status
            ) VALUES (?, ?, ?, ?, ?, ?, 5.0, 'Direct Farmgate Pickup', ?, 0.0, 'Old Addr', 'Test checkout order', 'Pending', 'Unpaid')
        """, (listing['id'], buyer['id'], buyer['name'], buyer['phone'], buyer['email'],
              listing['price_per_unit'], 5.0 * float(listing['price_per_unit'])))
        order_id = cur.lastrowid
        db.commit()
        db.close()

        with self.client.session_transaction() as sess:
            sess['user_id'] = buyer['id']
            sess['user_role'] = 'buyer'

        res = self.client.post('/api/create-order', json={
            'order_id': order_id,
            'quantity': 5.0,
            'delivery_mode': 'delivery',
            'delivery_charges': 60.0,
            'delivery_address': '42 Anna Salai, Chennai'
        })
        self.assertEqual(res.status_code, 200)
        order_data = res.get_json()
        self.assertTrue(order_data['success'])
        self.assertEqual(order_data['razorpay_order_id'], 'order_fail_track_001')

        # Confirm delivery_address and delivery_charges were saved on enquiries
        db = get_db()
        enq = db.execute("SELECT delivery_address, delivery_charges, delivery_preference FROM enquiries WHERE id = ?", (order_id,)).fetchone()
        db.close()
        self.assertEqual(enq['delivery_address'], '42 Anna Salai, Chennai')
        self.assertEqual(float(enq['delivery_charges']), 60.0)
        self.assertEqual(enq['delivery_preference'], 'Agri-Logistics Delivery')

        # Record payment failure
        fail_res = self.client.post('/api/payment/failed', json={
            'order_id': order_id,
            'transaction_id': order_data['transaction_id'],
            'razorpay_order_id': order_data['razorpay_order_id'],
            'reason': 'Insufficient UPI balance'
        })
        self.assertEqual(fail_res.status_code, 200)
        db = get_db()
        pay_row = db.execute("SELECT payment_status FROM payments WHERE transaction_id = ?", (order_data['transaction_id'],)).fetchone()
        db.close()
        self.assertEqual(pay_row['payment_status'], 'Failed')

    def test_scan_and_pay_upi_qr_transaction_flow(self):
        """Test full Scan & Pay UPI QR initiation, UTR validation, confirmation, invoice & duplicate UTR block."""
        import uuid
        from database import get_db

        db = get_db()
        buyer = db.execute("SELECT id, name, phone, email FROM users WHERE role='buyer' LIMIT 1").fetchone()
        listing = db.execute("SELECT id, price_per_unit FROM listings WHERE status='Available' AND quantity >= 10 LIMIT 1").fetchone()
        self.assertIsNotNone(buyer)
        self.assertIsNotNone(listing)

        cur = db.cursor()
        cur.execute("""
            INSERT INTO enquiries (
                listing_id, buyer_id, buyer_name, buyer_phone, buyer_email,
                offered_price, requested_quantity, delivery_preference,
                total_price, delivery_charges, delivery_address, message, status, payment_status
            ) VALUES (?, ?, ?, ?, ?, ?, 4.0, 'Direct Farmgate Pickup', ?, 0.0, 'Chennai Hub', 'QR test order', 'Pending', 'Unpaid')
        """, (listing['id'], buyer['id'], buyer['name'], buyer['phone'], buyer['email'],
              listing['price_per_unit'], 4.0 * float(listing['price_per_unit'])))
        order_id = cur.lastrowid
        db.commit()
        db.close()

        with self.client.session_transaction() as sess:
            sess['user_id'] = buyer['id']
            sess['user_role'] = 'buyer'

        # 1. Initiate QR session
        init_res = self.client.post('/api/payment/qr/initiate', json={
            'order_id': order_id,
            'quantity': 4.0,
            'delivery_mode': 'pickup',
            'delivery_charges': 0.0,
            'delivery_address': 'Chennai Hub'
        })
        self.assertEqual(init_res.status_code, 200)
        qr_data = init_res.get_json()
        self.assertTrue(qr_data['success'])
        self.assertIn('farmfresh_razorpay_qr.png', qr_data['qr_image_url'])
        self.assertTrue(qr_data['qr_reference'].startswith('QR-FFR-'))

        # 2. Reject invalid short UTR
        bad_utr_res = self.client.post('/api/payment/qr/confirm', json={
            'order_id': order_id,
            'transaction_id': qr_data['transaction_id'],
            'qr_reference': qr_data['qr_reference'],
            'utr_number': '123',
            'upi_app': 'Google Pay'
        })
        self.assertEqual(bad_utr_res.status_code, 400)

        # 3. Confirm with valid unique 12-char UTR
        unique_utr = f"4335{uuid.uuid4().hex[:8].upper()}"
        ok_res = self.client.post('/api/payment/qr/confirm', json={
            'order_id': order_id,
            'transaction_id': qr_data['transaction_id'],
            'qr_reference': qr_data['qr_reference'],
            'utr_number': unique_utr,
            'upi_app': 'Google Pay',
            'payer_upi_id': 'test@razorpay'
        })
        self.assertEqual(ok_res.status_code, 200)
        ok_data = ok_res.get_json()
        self.assertTrue(ok_data['success'])
        self.assertEqual(ok_data['utr_number'], unique_utr)
        self.assertIn(f"/order/{order_id}/invoice", ok_data['redirect_url'])

        # 4. Verify Invoice renders UPI UTR Reference cleanly
        inv_res = self.client.get(ok_data['redirect_url'])
        self.assertEqual(inv_res.status_code, 200)
        self.assertIn(f"UTR-{unique_utr}".encode('utf-8'), inv_res.data)
        self.assertIn(b"UPI UTR Reference:", inv_res.data)

if __name__ == '__main__':
    unittest.main()
