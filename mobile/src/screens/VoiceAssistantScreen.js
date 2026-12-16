import React, { useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

const SAMPLE_COMMANDS = [
  { label: 'Show urgent tomato lots', text: 'Show urgent tomato rescue listings' },
  { label: 'Check today mandi rates', text: 'Check Coimbatore vegetable mandi rates' },
  { label: 'Pending orders status', text: 'How many pending orders do I have?' },
  { label: 'தமிழ்: தக்காளி விலை', text: 'தக்காளி இன்றைய விலை என்ன?' },
];

export default function VoiceAssistantScreen({ navigation }) {
  const { lang, toggleLang } = useLanguage();
  const [speechText, setSpeechText] = useState('');
  const [busy, setBusy] = useState(false);
  const [response, setResponse] = useState(null);

  async function runVoiceCommand(overrideText) {
    const query = (overrideText ?? speechText).trim();
    if (!query) {
      Alert.alert('Command Required', 'Type or tap a voice command below.');
      return;
    }
    setSpeechText(query);
    setBusy(true);
    try {
      const res = await apiRequest('/api/ai/voice-command', {
        method: 'POST',
        body: { speech_text: query, lang },
      });
      setResponse(res);
    } catch (e) {
      Alert.alert('Voice Assistant Error', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
        <View style={styles.banner}>
          <View style={styles.rowBetween}>
            <Text style={styles.tag}>🎙️ BILINGUAL VOICE ASSISTANT</Text>
            <TouchableOpacity style={styles.langPill} onPress={toggleLang}>
              <Text style={styles.langText}>{lang === 'en' ? 'EN | தமிழ்' : 'தமிழ் | EN'}</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.title}>Speak or Type Command</Text>
          <Text style={styles.sub}>
            Get instant crop rates, urgent produce lots, and order status in English or Tamil.
          </Text>
        </View>

        <View style={[styles.card, SHADOW]}>
          <Text style={styles.cardTitle}>🗣️ Command Input</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Show urgent onion lots in Madurai"
            value={speechText}
            onChangeText={setSpeechText}
            multiline
          />
          <TouchableOpacity style={[styles.btn, busy && { opacity: 0.7 }]} onPress={() => runVoiceCommand()} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Run Assistant Command →</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>⚡ Quick Voice Prompts</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {SAMPLE_COMMANDS.map((c) => (
            <TouchableOpacity key={c.label} style={styles.chip} onPress={() => runVoiceCommand(c.text)}>
              <Text style={styles.chipText}>{c.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {response && (
          <View style={[styles.card, SHADOW, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]}>
            <Text style={styles.cardTitle}>🤖 Assistant Response</Text>
            {!!response.reply && <Text style={styles.reply}>{response.reply}</Text>}
            {!!response.spoken_response && <Text style={styles.reply}>{response.spoken_response}</Text>}
            {!!response.intent && (
              <Text style={styles.meta}>Intent: {response.intent}</Text>
            )}
            {Array.isArray(response.results) && response.results.length > 0 && (
              <View style={{ marginTop: 10 }}>
                {response.results.slice(0, 6).map((item, idx) => (
                  <TouchableOpacity
                    key={item.id || idx}
                    style={styles.resultItem}
                    onPress={() => item.id && navigation.navigate('ProductDetail', { listingId: item.id, initialItem: item })}
                  >
                    <Text style={{ fontWeight: '800', color: COLORS.text }}>
                      {item.crop_name || item.title || JSON.stringify(item)}
                    </Text>
                    {item.price_per_unit != null && (
                      <Text style={{ fontSize: 12, color: COLORS.primaryDeep, fontWeight: '700' }}>
                        ₹{item.price_per_unit}/{item.unit || 'kg'} • {item.district}
                      </Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  banner: { backgroundColor: COLORS.primaryDeep, borderRadius: 18, padding: 18, marginBottom: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { color: '#bbf7d0', fontSize: 11, fontWeight: '900' },
  langPill: { backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  langText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  title: { color: '#fff', fontSize: 21, fontWeight: '900', marginTop: 6 },
  sub: { color: '#dcfce7', fontSize: 12.5, marginTop: 4 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 12, padding: 12, fontSize: 14, minHeight: 72, textAlignVertical: 'top',
  },
  btn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textSecondary, marginBottom: 8 },
  chip: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  reply: { fontSize: 14, color: COLORS.text, lineHeight: 20 },
  meta: { fontSize: 11, color: COLORS.primaryDeep, fontWeight: '700', marginTop: 6 },
  resultItem: {
    backgroundColor: '#fff', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: COLORS.border, marginBottom: 6,
  },
});
