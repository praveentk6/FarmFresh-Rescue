import React, { useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function AiAssistantScreen() {
  const { lang, tr } = useLanguage();
  const [tab, setTab] = useState('chat'); // chat | rescue | freshness | price
  const [busy, setBusy] = useState(false);

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'bot',
      text: 'Vanakkam! Ask me about surplus crop pricing, shelf-life rescue, cold storage, or nearby buyers in Tamil Nadu.',
    },
  ]);

  // Rescue / Freshness / Price shared form
  const [cropName, setCropName] = useState('Tomatoes');
  const [qty, setQty] = useState('150');
  const [district, setDistrict] = useState('Coimbatore');
  const [storage, setStorage] = useState('Ambient / Room Temperature');
  const [currentPrice, setCurrentPrice] = useState('22');
  const [resultData, setResultData] = useState(null);

  async function handleSendChat() {
    const msg = chatInput.trim();
    if (!msg) return;
    setMessages((prev) => [...prev, { id: String(Date.now()), role: 'user', text: msg }]);
    setChatInput('');
    setBusy(true);
    try {
      const res = await apiRequest('/api/ai/chatbot', {
        method: 'POST',
        body: { message: msg, lang },
      });
      setMessages((prev) => [
        ...prev,
        { id: String(Date.now() + 1), role: 'bot', text: res.reply || 'No response received.' },
      ]);
    } catch (e) {
      Alert.alert('AI Chat Error', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function runTool(mode) {
    if (!cropName.trim()) {
      Alert.alert('Crop Required', 'Enter a crop name.');
      return;
    }
    setBusy(true);
    setResultData(null);
    try {
      if (mode === 'rescue') {
        const res = await apiRequest('/api/ai-rescue-advice', {
          method: 'POST',
          body: {
            crop_name: cropName.trim(),
            quantity: qty || '100',
            unit: 'kg',
            storage_condition: storage,
            location: district,
            urgency: 'Urgent Sale',
          },
        });
        setResultData({ mode: 'rescue', data: res });
      } else if (mode === 'freshness') {
        const res = await apiRequest('/api/ai/freshness-predict', {
          method: 'POST',
          body: {
            crop_name: cropName.trim(),
            quantity: Number(qty || 100),
            unit: 'kg',
            storage_condition: storage,
          },
        });
        setResultData({ mode: 'freshness', data: res });
      } else {
        const res = await apiRequest('/api/ai/price-recommend', {
          method: 'POST',
          body: {
            crop_name: cropName.trim(),
            quantity: Number(qty || 100),
            freshness_grade: 'Fresh',
            location: district,
            current_price: currentPrice ? Number(currentPrice) : null,
          },
        });
        setResultData({ mode: 'price', data: res });
      }
    } catch (e) {
      Alert.alert('AI Tool Error', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>🤖 {tr('FarmFresh AI Assistant', 'FarmFresh AI உதவியாளர்')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
          {[
            { k: 'chat', l: '💬 AI Chatbot' },
            { k: 'rescue', l: '⚡ Rescue Plan' },
            { k: 'freshness', l: '🥬 Freshness' },
            { k: 'price', l: '💰 Smart Price' },
          ].map((t) => (
            <TouchableOpacity
              key={t.k}
              style={[styles.tabBtn, tab === t.k && styles.tabActive]}
              onPress={() => { setTab(t.k); setResultData(null); }}
            >
              <Text style={[styles.tabText, tab === t.k && { color: '#fff' }]}>{t.l}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {tab === 'chat' ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 20 }}>
            {messages.map((m) => (
              <View
                key={m.id}
                style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.botBubble, SHADOW]}
              >
                <Text style={[styles.bubbleText, m.role === 'user' && { color: '#fff' }]}>{m.text}</Text>
              </View>
            ))}
            {busy && <ActivityIndicator size="small" color={COLORS.primary} style={{ marginTop: 8 }} />}
          </ScrollView>
          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatInput}
              placeholder="Ask about crop pricing, urgent buyers, shelf life..."
              value={chatInput}
              onChangeText={setChatInput}
            />
            <TouchableOpacity style={styles.sendBtn} onPress={handleSendChat} disabled={busy}>
              <Text style={styles.sendText}>Send</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, SHADOW]}>
            <Text style={styles.cardTitle}>
              {tab === 'rescue'
                ? '⚡ AI Surplus Rescue Advisor'
                : tab === 'freshness'
                  ? '🥬 Produce Freshness & Shelf-Life Predictor'
                  : '💰 Smart Rescue Price Recommender'}
            </Text>
            <Text style={styles.label}>Crop / Produce Name *</Text>
            <TextInput style={styles.input} value={cropName} onChangeText={setCropName} placeholder="e.g. Country Tomatoes" />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Quantity (kg)</Text>
                <TextInput style={styles.input} value={qty} onChangeText={setQty} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{tab === 'price' ? 'Current Price (₹/kg)' : 'District'}</Text>
                {tab === 'price' ? (
                  <TextInput style={styles.input} value={currentPrice} onChangeText={setCurrentPrice} keyboardType="numeric" />
                ) : (
                  <TextInput style={styles.input} value={district} onChangeText={setDistrict} />
                )}
              </View>
            </View>

            {tab !== 'price' && (
              <>
                <Text style={styles.label}>Storage Condition</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {['Ambient / Room Temperature', 'Shade / Ventilated Shed', 'Cold Storage'].map((st) => (
                    <TouchableOpacity
                      key={st}
                      style={[styles.chip, storage === st && styles.chipActive]}
                      onPress={() => setStorage(st)}
                    >
                      <Text style={[styles.chipText, storage === st && { color: '#fff' }]}>{st}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.runBtn, busy && { opacity: 0.7 }]}
              onPress={() => runTool(tab)}
              disabled={busy}
            >
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.runBtnText}>Analyze with FarmFresh AI ✨</Text>}
            </TouchableOpacity>
          </View>

          {resultData && (
            <View style={[styles.card, SHADOW, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]}>
              <Text style={styles.cardTitle}>📊 AI Analysis Result</Text>
              {Object.entries(resultData.data || {}).map(([k, v]) => {
                if (v === null || v === undefined || typeof v === 'function') return null;
                const valStr = Array.isArray(v)
                  ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join('\n• ')
                  : typeof v === 'object'
                    ? JSON.stringify(v, null, 2)
                    : String(v);
                return (
                  <View key={k} style={styles.resRow}>
                    <Text style={styles.resKey}>{k.replace(/_/g, ' ')}</Text>
                    <Text style={styles.resVal}>{Array.isArray(v) && v.length ? `• ${valStr}` : valStr}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: '#fff', padding: 14, borderBottomWidth: 1, borderColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  tabBtn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f1f5f9' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  bubble: { maxWidth: '84%', borderRadius: 16, padding: 12, marginBottom: 10 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: COLORS.primary },
  botBubble: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border },
  bubbleText: { fontSize: 13.5, color: COLORS.text, lineHeight: 19 },
  chatInputBar: {
    flexDirection: 'row', gap: 8, padding: 10, backgroundColor: '#fff',
    borderTopWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  chatInput: {
    flex: 1, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14,
  },
  sendBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12 },
  sendText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginTop: 8, marginBottom: 4 },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: COLORS.text,
  },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#e2e8f0' },
  chipActive: { backgroundColor: COLORS.primaryDeep },
  chipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  runBtn: {
    backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 14,
  },
  runBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  resRow: { paddingVertical: 6, borderBottomWidth: 1, borderColor: '#dcfce7' },
  resKey: { fontSize: 11, fontWeight: '900', color: COLORS.primaryDeep, textTransform: 'uppercase' },
  resVal: { fontSize: 13, color: COLORS.text, marginTop: 2, lineHeight: 19 },
});
