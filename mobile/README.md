# FarmFresh Rescue — React Native Mobile App (Android)

Native Android mobile application for **FarmFresh Rescue** built with **React Native + Expo**, connected directly to your existing Flask backend (`https://farmfresh-rescue.onrender.com` by default, with a built-in server switcher for local development).

## Features Included

- **Authentication (Buyer & Farmer):** Clean 2-role Login and Register screens with Email OTP verification. Admin login remains restricted to the web admin portal.
- **Home:** Live platform impact KPIs, Urgent Rescue horizontal carousel with real produce photos, and Fresh Harvests feed.
- **Rescue Market:** Real-time search, Urgent Only toggle, category chips, and sorting.
- **Product Details:** High-resolution produce image, discount & rescue pricing, verified seller badge, direct WhatsApp/Call farmer actions, and customer reviews with seller replies.
- **Checkout & Payments:** Quantity selector, Pickup/Delivery toggle, **Scan & Pay Razorpay BHIM UPI QR** with UTR confirmation, Razorpay Web Checkout, and Cash on Delivery.
- **Buyer Dashboard:** Order tracking, **Write a Review** modal for delivered orders, meeting management (Confirm / Reschedule / Cancel), and notifications.
- **Seller Dashboard:** Active produce listings, incoming buyer orders, meeting reschedule Accept/Reject, product reviews, and **+ Sell Produce** quick listing modal.
- **Profile & Mandi Rates:** Account details, live Mandi price ticker, and one-tap **Backend Server Switcher** (Render Live vs. Local Flask).

---

## Quick Start (Android via Expo Go)

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- **Expo Go** installed on your Android phone from the Google Play Store

### Run on Your Phone
```bash
cd mobile
npm install
npx expo start
```
Scan the QR code in the terminal using the **Expo Go** app on Android.

---

## Switching Between Render Live & Local Flask Server

By default, the app connects to:
`https://farmfresh-rescue.onrender.com`

To test against a local Flask server (`python app.py` on port `5000`):
1. Open the **Profile** tab in the mobile app.
2. Scroll to **Backend Server** and choose:
   - **Render Live (`https://farmfresh-rescue.onrender.com`)**
   - **Android Emulator (`http://10.0.2.2:5000`)**
   - Or type your PC's Wi-Fi LAN IP (e.g. `http://192.168.1.10:5000`) and tap **Save Server URL**.

---

## Building a Standalone Android APK (EAS Build)

An `eas.json` configuration is already included with a `preview` profile set to output an installable `.apk`:

```bash
cd mobile
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

Once the build finishes, download and install the generated `.apk` directly on any Android device.
