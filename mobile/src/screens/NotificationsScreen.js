import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

export default function NotificationsScreen() {
  const { tr } = useLanguage();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest('/api/notifications/poll');
      setItems(res.notifications || []);
      setUnread(res.unread_count ?? 0);
    } catch (e) {
      Alert.alert('Notifications Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function markOneRead(id) {
    try {
      await apiRequest(`/api/mobile/notifications/read/${id}`, { method: 'POST', body: {} });
      loadNotifications();
    } catch (_) {}
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/mobile/notifications/read-all', { method: 'POST', body: {} });
      Alert.alert('Done', 'All notifications marked as read.');
      loadNotifications();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>🔔 {tr('Notifications Center', 'அறிவிப்பு மையம்')}</Text>
          <Text style={styles.sub}>{unread} {tr('unread alert(s)', 'படிக்காத அறிவிப்பு(கள்)')}</Text>
        </View>
        {items.length > 0 && (
          <TouchableOpacity style={styles.readAllBtn} onPress={markAllRead}>
            <Text style={styles.readAllText}>✓ Mark All Read</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadNotifications(); }} />}
        >
          {items.length === 0 ? (
            <Text style={styles.empty}>You are all caught up! No notifications yet.</Text>
          ) : (
            items.map((n) => {
              const isUnread = n.is_read === 0 || n.is_read === false;
              return (
                <TouchableOpacity
                  key={n.id}
                  style={[styles.card, SHADOW, isUnread && styles.unreadCard]}
                  onPress={() => isUnread && markOneRead(n.id)}
                  activeOpacity={0.85}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{n.title}</Text>
                    {isUnread && (
                      <View style={styles.dotWrap}>
                        <View style={styles.dot} />
                        <Text style={styles.newTag}>NEW</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.msg}>{n.message}</Text>
                  <View style={styles.footerRow}>
                    <Text style={styles.time}>{String(n.created_at || '').slice(0, 16)}</Text>
                    {isUnread && <Text style={styles.tapRead}>Tap to mark read</Text>}
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: COLORS.border,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  readAllBtn: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
  },
  readAllText: { color: COLORS.primaryDeep, fontSize: 12, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 48, fontSize: 14 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 10,
  },
  unreadCard: {
    backgroundColor: '#f0fdf4', borderColor: '#86efac',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1 },
  dotWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  newTag: { fontSize: 10, fontWeight: '900', color: COLORS.primaryDeep },
  msg: { fontSize: 13, color: COLORS.textSecondary, marginTop: 5, lineHeight: 18 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  time: { fontSize: 11, color: COLORS.textMuted },
  tapRead: { fontSize: 11, fontWeight: '700', color: COLORS.buyerBlue },
});
