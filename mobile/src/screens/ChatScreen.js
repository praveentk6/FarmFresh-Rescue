import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, resolveImageUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import PhotoPickerModal from '../components/PhotoPickerModal';
import { COLORS, SHADOW } from '../theme/theme';

export default function ChatScreen({ route }) {
  const { user } = useAuth();
  const { tr } = useLanguage();
  const initialRecipientId = route?.params?.recipientId || null;
  const initialRecipientName = route?.params?.recipientName || '';
  const orderId = route?.params?.orderId || null;
  const listingId = route?.params?.listingId || null;
  const meetingId = route?.params?.meetingId || null;
  const mode = route?.params?.mode || (meetingId ? 'direct' : 'chat'); // 'chat' | 'direct'

  const [threads, setThreads] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [activePeer, setActivePeer] = useState(
    initialRecipientId ? { id: initialRecipientId, name: initialRecipientName || `User #${initialRecipientId}` } : null
  );
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const loadThreads = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/chats');
      setThreads(res.threads || []);
      setContacts(res.contacts || []);
    } catch (e) {
      Alert.alert('Chat Load Error', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (peerId) => {
    if (!peerId) return;
    try {
      if (mode === 'direct') {
        const qs = meetingId ? `?meeting_id=${meetingId}` : '';
        const res = await apiRequest(`/api/direct-messages/${peerId}${qs}`);
        setMessages(res.messages || []);
      } else {
        const qs = orderId ? `?order_id=${orderId}` : '';
        const res = await apiRequest(`/api/chat/messages/${peerId}${qs}`);
        setMessages(res.messages || []);
      }
    } catch (e) {
      Alert.alert('Messages Error', e.message);
    }
  }, [orderId, meetingId, mode]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (activePeer?.id) {
      loadMessages(activePeer.id);
    }
  }, [activePeer?.id, loadMessages]);

  async function sendMessage(imageFilename = null) {
    if (!activePeer?.id) return;
    const text = input.trim();
    if (!text && !imageFilename) return;
    setSending(true);
    try {
      if (mode === 'direct' && !imageFilename) {
        const qs = meetingId ? `?meeting_id=${meetingId}` : '';
        await apiRequest(`/api/direct-messages/${activePeer.id}${qs}`, {
          method: 'POST',
          body: { message: text },
        });
      } else {
        await apiRequest('/api/chat/send', {
          method: 'POST',
          body: {
            recipient_id: activePeer.id,
            message: text,
            image_filename: imageFilename,
            order_id: orderId,
            listing_id: listingId,
          },
        });
      }
      setInput('');
      loadMessages(activePeer.id);
    } catch (e) {
      Alert.alert('Send Error', e.message);
    } finally {
      setSending(false);
    }
  }

  async function handlePickedPhoto(dataUri) {
    setSending(true);
    try {
      const up = await apiRequest('/api/mobile/upload-image', {
        method: 'POST',
        body: { image_base64: dataUri, prefix: 'chat' },
      });
      await sendMessage(up.filename);
    } catch (e) {
      Alert.alert('Photo Upload Error', e.message);
      setSending(false);
    }
  }

  if (!activePeer) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>💬 {tr('Live Farm & Buyer Chat', 'நேரடி பண்ணை & வாங்குபவர் உரையாடல்')}</Text>
          <Text style={styles.sub}>{tr('Message counterparties directly or share produce photos.', 'நேரடியாக செய்தி மற்றும் விளைபொருள் புகைப்படங்களைப் பகிரவும்.')}</Text>
        </View>
        {loading ? (
          <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
            {threads.length > 0 && (
              <>
                <Text style={styles.secTitle}>Recent Conversations</Text>
                {threads.map((t, idx) => {
                  const peerId = t.other_user_id || t.partner_id || t.recipient_id || t.id;
                  const peerName = t.other_user_name || t.partner_name || t.name || `User #${peerId}`;
                  return (
                    <TouchableOpacity
                      key={`t-${peerId}-${idx}`}
                      style={[styles.card, SHADOW]}
                      onPress={() => setActivePeer({ id: peerId, name: peerName })}
                    >
                      <Text style={styles.cardTitle}>💬 {peerName}</Text>
                      {!!t.last_message && <Text style={styles.meta} numberOfLines={1}>{t.last_message}</Text>}
                    </TouchableOpacity>
                  );
                })}
              </>
            )}

            <Text style={[styles.secTitle, { marginTop: 10 }]}>Start New Chat</Text>
            {contacts.map((c) => (
              <TouchableOpacity
                key={`c-${c.id}`}
                style={[styles.card, SHADOW]}
                onPress={() => setActivePeer({ id: c.id, name: c.name })}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>
                    {c.role === 'farmer' ? '👨‍🌾' : '🛒'} {c.name} {c.is_verified_seller ? '✓' : ''}
                  </Text>
                  <Text style={styles.chatTag}>Chat →</Text>
                </View>
                <Text style={styles.meta}>{c.district || c.location || 'Tamil Nadu'} &bull; {c.phone || ''}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.chatHeader}>
        <TouchableOpacity onPress={() => setActivePeer(null)} style={styles.backPill}>
          <Text style={styles.backText}>← Threads</Text>
        </TouchableOpacity>
        <Text style={styles.peerTitle} numberOfLines={1}>{activePeer.name}</Text>
        <TouchableOpacity onPress={() => loadMessages(activePeer.id)} style={styles.backPill}>
          <Text style={styles.backText}>↻</Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 20 }}>
          {messages.length === 0 ? (
            <Text style={styles.empty}>No messages yet. Say hello to start discussing produce details!</Text>
          ) : (
            messages.map((m, idx) => {
              const mine = Number(m.sender_id) === Number(user?.id);
              return (
                <View key={m.id || idx} style={[styles.bubble, mine ? styles.myBubble : styles.theirBubble, SHADOW]}>
                  {!!m.image_filename && (
                    <Image source={{ uri: resolveImageUrl(m.image_filename) }} style={styles.chatImg} />
                  )}
                  <Text style={[styles.bubbleText, mine && { color: '#fff' }]}>{m.message || m.message_text}</Text>
                  <Text style={[styles.timeText, mine && { color: '#dcfce7' }]}>{String(m.created_at || '').slice(11, 16)}</Text>
                </View>
              );
            })
          )}
        </ScrollView>

        <View style={styles.inputBar}>
          <TouchableOpacity style={styles.photoBtn} onPress={() => setPickerOpen(true)}>
            <Text style={{ fontSize: 18 }}>📷</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.input}
            placeholder="Write a message..."
            value={input}
            onChangeText={setInput}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={() => sendMessage(null)} disabled={sending}>
            {sending ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.sendText}>Send</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <PhotoPickerModal
        visible={pickerOpen}
        title="Send Produce Photo"
        onClose={() => setPickerOpen(false)}
        onPicked={handlePickedPhoto}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  secTitle: { fontSize: 13, fontWeight: '900', color: COLORS.textSecondary, marginBottom: 8 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  chatTag: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  chatHeader: {
    backgroundColor: '#fff', padding: 12, borderBottomWidth: 1, borderColor: COLORS.border,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
  },
  backPill: { backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  backText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  peerTitle: { flex: 1, fontSize: 16, fontWeight: '900', color: COLORS.text, textAlign: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  bubble: { maxWidth: '82%', borderRadius: 16, padding: 12, marginBottom: 10 },
  myBubble: { alignSelf: 'flex-end', backgroundColor: COLORS.primary },
  theirBubble: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border },
  chatImg: { width: 190, height: 140, borderRadius: 10, marginBottom: 6 },
  bubbleText: { fontSize: 13.5, color: COLORS.text },
  timeText: { fontSize: 10, color: COLORS.textMuted, marginTop: 4, alignSelf: 'flex-end' },
  inputBar: {
    flexDirection: 'row', gap: 8, padding: 10, backgroundColor: '#fff',
    borderTopWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  photoBtn: {
    width: 42, height: 42, borderRadius: 12, backgroundColor: '#f1f5f9',
    alignItems: 'center', justifyContent: 'center',
  },
  input: {
    flex: 1, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1',
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14,
  },
  sendBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12 },
  sendText: { color: '#fff', fontWeight: '800', fontSize: 13 },
});
