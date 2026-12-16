import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet,
  ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import PhotoPickerModal from '../components/PhotoPickerModal';
import { COLORS, SHADOW } from '../theme/theme';

export default function QualityGradingScreen() {
  const { tr } = useLanguage();
  const [cropName, setCropName] = useState('Tomatoes');
  const [pickedUri, setPickedUri] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    apiRequest('/api/mobile/quality-grading/history')
      .then((res) => setHistory(res.inspections || []))
      .catch(() => {});
  }, []);

  async function runGrading() {
    if (!pickedUri) {
      Alert.alert('Photo Required', 'Please select or capture a produce photo first.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest('/api/ai/grade-produce', {
        method: 'POST',
        body: { crop_name: cropName.trim() || 'Produce', image_base64: pickedUri },
      });
      setResult(res);
      const hist = await apiRequest('/api/mobile/quality-grading/history');
      setHistory(hist.inspections || []);
    } catch (e) {
      Alert.alert('Grading Error', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        <View style={[styles.card, SHADOW]}>
          <Text style={styles.title}>🔬 {tr('AI Produce Quality Grading', 'AI விளைபொருள் தர ஆய்வு')}</Text>
          <Text style={styles.sub}>
            Upload a crop photo for instant Grade A/B/C analysis, color score, defect scan, and target buyer recommendations.
          </Text>

          <Text style={styles.label}>Crop Name</Text>
          <TextInput style={styles.input} value={cropName} onChangeText={setCropName} placeholder="e.g. Tomatoes" />

          <TouchableOpacity style={styles.uploadBox} onPress={() => setPickerOpen(true)}>
            {pickedUri ? (
              <Image source={{ uri: pickedUri }} style={styles.previewImg} />
            ) : (
              <Text style={styles.uploadHint}>📷 Tap to Pick / Capture Produce Photo</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={[styles.btn, busy && { opacity: 0.7 }]} onPress={runGrading} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Grade Produce Quality →</Text>}
          </TouchableOpacity>
        </View>

        {result && (
          <View style={[styles.card, SHADOW, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.gradeTitle}>Grade: {result.quality_grade}</Text>
              <Text style={styles.confBadge}>{result.confidence}% Confidence</Text>
            </View>
            {!!result.freshness_assessment && <Text style={styles.meta}>🌿 {result.freshness_assessment}</Text>}
            <View style={styles.metricsRow}>
              {result.color_score != null && (
                <View style={styles.metricBox}>
                  <Text style={styles.metricVal}>{result.color_score}</Text>
                  <Text style={styles.metricLbl}>Color Score</Text>
                </View>
              )}
              {result.defect_score != null && (
                <View style={styles.metricBox}>
                  <Text style={styles.metricVal}>{result.defect_score}</Text>
                  <Text style={styles.metricLbl}>Defect Score</Text>
                </View>
              )}
            </View>
            {Array.isArray(result.target_buyers) && result.target_buyers.length > 0 && (
              <Text style={styles.meta}>🎯 Recommended Buyers: {result.target_buyers.join(', ')}</Text>
            )}
          </View>
        )}

        {history.length > 0 && (
          <View style={[styles.card, SHADOW]}>
            <Text style={styles.histTitle}>📜 Recent Quality Inspections</Text>
            {history.map((h) => (
              <View key={h.id} style={styles.histRow}>
                {!!h.image_filename && (
                  <Image source={{ uri: h.photo_url || resolveImageUrl(h.image_filename) }} style={styles.histThumb} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', color: COLORS.text }}>{h.crop_name} — {h.quality_grade}</Text>
                  <Text style={{ fontSize: 12, color: COLORS.textMuted }}>{h.freshness_assessment}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <PhotoPickerModal
        visible={pickerOpen}
        title="Select Produce Photo for AI Grading"
        onClose={() => setPickerOpen(false)}
        onPicked={(uri) => setPickedUri(uri)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12.5, color: COLORS.textMuted, marginTop: 4, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 4 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 12,
  },
  uploadBox: {
    borderWidth: 2, borderStyle: 'dashed', borderColor: COLORS.primaryBorder,
    borderRadius: 14, minHeight: 150, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.primarySoft, overflow: 'hidden',
  },
  uploadHint: { fontSize: 13, fontWeight: '800', color: COLORS.primaryDeep },
  previewImg: { width: '100%', height: 180, resizeMode: 'cover' },
  btn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 14 },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  gradeTitle: { fontSize: 18, fontWeight: '900', color: COLORS.primaryDeep },
  confBadge: {
    backgroundColor: COLORS.primary, color: '#fff', fontSize: 11, fontWeight: '800',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999,
  },
  meta: { fontSize: 13, color: COLORS.text, marginTop: 8, lineHeight: 19 },
  metricsRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  metricBox: { flex: 1, backgroundColor: '#fff', padding: 10, borderRadius: 10, alignItems: 'center' },
  metricVal: { fontSize: 18, fontWeight: '900', color: COLORS.primaryDark },
  metricLbl: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  histTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 10 },
  histRow: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f1f5f9' },
  histThumb: { width: 48, height: 48, borderRadius: 8 },
});
