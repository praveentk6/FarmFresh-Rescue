import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import ProductCard from '../components/ProductCard';
import ScheduleMeetingModal from '../components/ScheduleMeetingModal';
import { COLORS, SHADOW } from '../theme/theme';

export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const { lang, toggleLang, tr } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [meetItem, setMeetItem] = useState(null);

  const fetchHome = useCallback(async () => {
    try {
      setError('');
      const res = await apiRequest('/api/mobile/home');
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to connect to FarmFresh server.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchHome();
  }, [fetchHome]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchHome();
  };

  const stats = data?.stats || {};
  const urgentListings = data?.urgent_listings || [];
  const freshListings = data?.fresh_listings || [];
  const announcements = data?.announcements || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
      >
        {/* Hero Header */}
        <View style={styles.hero}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={styles.heroGreeting}>
                🌾 Vanakkam, {user?.name?.split(' ')[0] || 'Friend'}!
              </Text>
              <Text style={styles.heroTitle}>FarmFresh Rescue</Text>
              <Text style={styles.heroSub}>Direct Farm Marketplace &bull; Zero Waste</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TouchableOpacity
                style={[styles.rolePill, { paddingHorizontal: 9 }]}
                onPress={toggleLang}
              >
                <Text style={styles.rolePillText}>{lang === 'en' ? 'EN | த' : 'த | EN'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rolePill}
                onPress={() => navigation.navigate('Notifications')}
              >
                <Text style={styles.rolePillText}>🔔</Text>
              </TouchableOpacity>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>
                  {user?.role === 'admin' ? '🛡️ Admin' : user?.role === 'farmer' ? '👨‍🌾 Seller' : '🛒 Buyer'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.heroActions}>
            <TouchableOpacity
              style={styles.heroBtnUrgent}
              onPress={() => navigation.navigate('MarketTab', { initialUrgent: true })}
            >
              <Text style={styles.heroBtnText}>⚡ Urgent Rescue ({stats.urgent_count || 0})</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.heroBtnOutline}
              onPress={() => navigation.navigate('DashboardTab')}
            >
              <Text style={styles.heroBtnOutlineText}>
                {user?.role === 'farmer' ? '➕ My Farm Hub' : '📦 My Orders'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Live Impact KPIs */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, SHADOW]}>
            <Text style={styles.kpiVal}>{stats.available_count ?? '--'}</Text>
            <Text style={styles.kpiLabel}>Active Lots</Text>
          </View>
          <View style={[styles.kpiCard, SHADOW, { borderColor: COLORS.urgentBorder, backgroundColor: COLORS.urgentSoft }]}>
            <Text style={[styles.kpiVal, { color: COLORS.urgent }]}>{stats.urgent_count ?? '--'}</Text>
            <Text style={styles.kpiLabel}>Urgent Rescue</Text>
          </View>
          <View style={[styles.kpiCard, SHADOW]}>
            <Text style={[styles.kpiVal, { color: COLORS.primary }]}>{stats.rescued_count ?? '--'}</Text>
            <Text style={styles.kpiLabel}>Rescued</Text>
          </View>
        </View>

        {/* Dedicated Nearby Location Radar Banner (Role-Smart for Buyer & Farmer) */}
        <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
          <TouchableOpacity
            style={[SHADOW, {
              backgroundColor: user?.role === 'farmer' ? '#14532d' : '#0369a1',
              borderRadius: 14, padding: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
            }]}
            onPress={() => navigation.navigate(user?.role === 'farmer' ? 'NearbySeller' : 'NearbyBuyer')}
            activeOpacity={0.88}
          >
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '900', color: '#fff' }}>
                📍 {user?.role === 'farmer' ? 'Nearby Buyers & Local Products' : 'Nearby Farmers & Products'}
              </Text>
              <Text style={{ fontSize: 11, color: '#e0f2fe', marginTop: 2, fontWeight: '600' }}>
                {user?.role === 'farmer'
                  ? 'Find closest buyers, open demand & local market lots by km'
                  : 'Discover verified nearby farms & fresh produce sorted by km'}
              </Text>
            </View>
            <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 }}>
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '900' }}>Explore →</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Dedicated Direct Meeting & Reschedule Modules Strip (Buyer & Farmer) */}
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginBottom: 14 }}>
          <TouchableOpacity
            style={[SHADOW, {
              flex: 1, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#6ee7b7',
              borderRadius: 14, padding: 12,
            }]}
            onPress={() => navigation.navigate('MeetFarmers')}
            activeOpacity={0.85}
          >
            <Text style={{ fontSize: 13, fontWeight: '900', color: '#065f46' }}>🤝 Direct Meeting</Text>
            <Text style={{ fontSize: 10.5, color: '#047857', marginTop: 2, fontWeight: '600' }}>
              Every product • Farm visit
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[SHADOW, {
              flex: 1, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#93c5fd',
              borderRadius: 14, padding: 12,
            }]}
            onPress={() => navigation.navigate('BuyerReschedule')}
            activeOpacity={0.85}
          >
            <Text style={{ fontSize: 13, fontWeight: '900', color: '#0369a1' }}>🔄 Reschedule</Text>
            <Text style={{ fontSize: 10.5, color: '#0284c7', marginTop: 2, fontWeight: '600' }}>
              Buyer &amp; Farmer meetings
            </Text>
          </TouchableOpacity>
        </View>

        {/* Quick Navigation Strip matching Web Navbar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8, marginBottom: 16 }}
        >
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('MarketTab', { initialUrgent: true })}
          >
            <Text style={styles.quickPillText}>⚡ Urgent Rescue</Text>
          </TouchableOpacity>
          {user?.role === 'buyer' && (
            <>
              <TouchableOpacity
                style={[styles.quickPill, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]}
                onPress={() => navigation.navigate('RescueMarket')}
              >
                <Text style={styles.quickPillText}>🛒 Rescue Market</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quickPill, { backgroundColor: COLORS.buyerSoft, borderColor: COLORS.buyerBorder }]}
                onPress={() => navigation.navigate('PostRequirement')}
              >
                <Text style={[styles.quickPillText, { color: '#0369a1' }]}>➕ + Post Requirement</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickPill}
                onPress={() => navigation.navigate('MeetFarmers')}
              >
                <Text style={styles.quickPillText}>🤝 Meet Farmers</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quickPill, { backgroundColor: '#eff6ff', borderColor: '#93c5fd' }]}
                onPress={() => navigation.navigate('BuyerReschedule')}
              >
                <Text style={[styles.quickPillText, { color: '#0369a1' }]}>🔄 Reschedule</Text>
              </TouchableOpacity>
            </>
          )}
          {user?.role === 'farmer' && (
            <>
              <TouchableOpacity
                style={[styles.quickPill, { backgroundColor: COLORS.urgentSoft, borderColor: COLORS.urgentBorder }]}
                onPress={() => navigation.navigate('RescueProductsManager', { autoOpenAdd: true })}
              >
                <Text style={[styles.quickPillText, { color: COLORS.urgent }]}>⚡ + Add Urgent Rescue</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quickPill, { backgroundColor: '#eff6ff', borderColor: '#93c5fd' }]}
                onPress={() => navigation.navigate('BuyerReschedule')}
              >
                <Text style={[styles.quickPillText, { color: '#0369a1' }]}>🔄 Reschedule Meetings</Text>
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('FindBuyers')}
          >
            <Text style={styles.quickPillText}>🤝 Find Buyers</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('WasteAnalytics')}
          >
            <Text style={styles.quickPillText}>📊 Waste Analytics</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('MandiRates')}
          >
            <Text style={styles.quickPillText}>💹 Mandi Rates</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('DemandTrends')}
          >
            <Text style={styles.quickPillText}>📈 {tr('Demand Trends', 'தேவை கணிப்பு')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.quickPill, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]}
            onPress={() => navigation.navigate('AiAssistant')}
          >
            <Text style={styles.quickPillText}>🤖 {tr('AI Assistant', 'AI உதவியாளர்')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('VoiceAssistant')}
          >
            <Text style={styles.quickPillText}>🎙️ {tr('Voice AI', 'குரல் AI')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('QualityGrading')}
          >
            <Text style={styles.quickPillText}>🔬 {tr('Quality Grade', 'தரம்')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('LiveMap')}
          >
            <Text style={styles.quickPillText}>🗺️ {tr('Live Map', 'வரைபடம்')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('WeatherAlerts')}
          >
            <Text style={styles.quickPillText}>🌦️ {tr('Weather', 'வானிலை')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickPill}
            onPress={() => navigation.navigate('Chat')}
          >
            <Text style={styles.quickPillText}>💬 {tr('Chat', 'உரையாடல்')}</Text>
          </TouchableOpacity>
          {user?.role === 'farmer' && (
            <>
              <TouchableOpacity
                style={[styles.quickPill, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
                onPress={() => navigation.navigate('MeetAndSell')}
              >
                <Text style={styles.quickPillText}>🤝 Meet &amp; Sell</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickPill}
                onPress={() => navigation.navigate('FarmerOffers')}
              >
                <Text style={styles.quickPillText}>💼 Buyer Needs</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>

        {/* Active Platform Announcements */}
        {announcements.length > 0 && (
          <View style={{ paddingHorizontal: 16, marginBottom: 14 }}>
            {announcements.slice(0, 2).map((ann) => (
              <View
                key={ann.id}
                style={{
                  backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe',
                  borderRadius: 12, padding: 12, marginBottom: 8,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '900', color: '#1e40af' }}>
                  📢 {ann.title}
                </Text>
                <Text style={{ fontSize: 12, color: '#1e3a8a', marginTop: 2 }}>{ann.message}</Text>
              </View>
            ))}
          </View>
        )}

        {loading && (
          <View style={{ padding: 30, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={{ marginTop: 10, color: COLORS.textMuted }}>Loading live harvests from Render...</Text>
          </View>
        )}

        {!!error && !loading && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
            <TouchableOpacity onPress={fetchHome} style={styles.retryBtn}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Retry Connection</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Urgent Harvest Rescue Carousel */}
        {urgentListings.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionBadge}>🚨 PRIORITY CLEARANCE</Text>
                <Text style={styles.sectionTitle}>Urgent Harvest Rescue</Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('MarketTab', { initialUrgent: true })}>
                <Text style={styles.seeAll}>View All →</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={urgentListings}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <ProductCard
                  item={item}
                  compact
                  onPress={() => navigation.navigate('ProductDetail', { listingId: item.id, initialItem: item })}
                  onOrderNow={() => navigation.navigate('Checkout', { listing: item })}
                  onMeetSell={user?.role !== 'farmer' ? () => setMeetItem(item) : undefined}
                />
              )}
            />
          </View>
        )}

        {/* Fresh Direct Harvests */}
        {freshListings.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionBadge, { color: COLORS.primaryDark }]}>🌱 FARM GATE FRESH</Text>
                <Text style={styles.sectionTitle}>Latest Direct Harvests</Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('MarketTab', { initialUrgent: false })}>
                <Text style={styles.seeAll}>Browse All →</Text>
              </TouchableOpacity>
            </View>

            {freshListings.slice(0, 6).map((item) => (
              <ProductCard
                key={item.id}
                item={item}
                onPress={() => navigation.navigate('ProductDetail', { listingId: item.id, initialItem: item })}
                onOrderNow={() => navigation.navigate('Checkout', { listing: item })}
                onMeetSell={user?.role !== 'farmer' ? () => setMeetItem(item) : undefined}
              />
            ))}
          </View>
        )}
      </ScrollView>
      <ScheduleMeetingModal
        visible={Boolean(meetItem)}
        item={meetItem}
        isRescueProduct={false}
        onClose={() => setMeetItem(null)}
        onScheduled={() => navigation.navigate('BuyerReschedule')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { paddingBottom: 28 },
  hero: {
    backgroundColor: COLORS.primaryDeep,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 22,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroGreeting: { color: '#bbf7d0', fontSize: 13, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 2 },
  heroSub: { color: '#dcfce7', fontSize: 12, marginTop: 2 },
  rolePill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  rolePillText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  heroBtnUrgent: {
    flex: 1, backgroundColor: COLORS.urgent, paddingVertical: 11,
    borderRadius: 12, alignItems: 'center',
  },
  heroBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  heroBtnOutline: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)', paddingVertical: 11,
    borderRadius: 12, alignItems: 'center',
  },
  heroBtnOutlineText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  kpiGrid: {
    flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: -12, marginBottom: 16,
  },
  kpiCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 12,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  kpiVal: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  kpiLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700', marginTop: 2 },
  quickPill: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999,
  },
  quickPillText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDeep },
  section: { paddingHorizontal: 16, marginBottom: 20 },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12,
  },
  sectionBadge: { fontSize: 10, fontWeight: '800', color: COLORS.urgent, letterSpacing: 0.6 },
  sectionTitle: { fontSize: 19, fontWeight: '900', color: COLORS.text, marginTop: 2 },
  seeAll: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  errorBox: {
    margin: 16, padding: 14, borderRadius: 12, backgroundColor: COLORS.dangerSoft,
    borderWidth: 1, borderColor: '#fecaca', alignItems: 'center',
  },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  retryBtn: { backgroundColor: COLORS.danger, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8 },
});
