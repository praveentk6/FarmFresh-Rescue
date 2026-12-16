import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { COLORS } from '../theme/theme';

const PICKER_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      margin: 0; padding: 20px; background: #f8fafc; color: #0f172a;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      min-height: 85vh; text-align: center;
    }
    .box {
      background: #fff; border: 2px dashed #16a34a; border-radius: 16px;
      padding: 28px 20px; width: 90%; max-width: 340px;
    }
    .icon { font-size: 42px; margin-bottom: 10px; }
    h3 { margin: 0 0 8px; font-size: 17px; }
    p { margin: 0 0 18px; font-size: 13px; color: #64748b; }
    label {
      display: inline-block; background: #16a34a; color: #fff; font-weight: 800;
      padding: 12px 22px; border-radius: 12px; font-size: 14px; cursor: pointer;
    }
    input[type=file] { display: none; }
    #status { margin-top: 14px; font-size: 12px; color: #15803d; font-weight: 700; }
  </style>
</head>
<body>
  <div class="box">
    <div class="icon">📷</div>
    <h3>Choose or Capture Photo</h3>
    <p>Select an image from your phone gallery or camera (JPG, PNG, WEBP).</p>
    <label for="fileInput">Select Photo</label>
    <input id="fileInput" type="file" accept="image/*" />
    <div id="status"></div>
  </div>
  <script>
    document.getElementById('fileInput').addEventListener('change', function(e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      document.getElementById('status').innerText = 'Optimizing photo...';
      var reader = new FileReader();
      reader.onload = function(ev) {
        var img = new Image();
        img.onload = function() {
          var maxDim = 1000;
          var w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
            else { w = Math.round(w * maxDim / h); h = maxDim; }
          }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          var out = canvas.toDataURL('image/jpeg', 0.82);
          window.ReactNativeWebView.postMessage(JSON.stringify({
            ok: true,
            dataUri: out,
            filename: file.name || 'photo.jpg'
          }));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  </script>
</body>
</html>
`;

export default function PhotoPickerModal({ visible, title = 'Upload Photo', onClose, onPicked }) {
  function handleMessage(event) {
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      if (payload.ok && payload.dataUri) {
        onPicked(payload.dataUri, payload.filename);
        onClose();
      }
    } catch (_) {}
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.top}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.webWrap}>
            <WebView
              originWhitelist={['*']}
              source={{ html: PICKER_HTML }}
              onMessage={handleMessage}
              allowFileAccess
              javaScriptEnabled
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    height: 400, overflow: 'hidden',
  },
  top: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: COLORS.border,
  },
  title: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  closeBtn: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1f5f9',
    alignItems: 'center', justifyContent: 'center',
  },
  closeText: { fontSize: 14, fontWeight: '800', color: COLORS.textSecondary },
  webWrap: { flex: 1 },
});
