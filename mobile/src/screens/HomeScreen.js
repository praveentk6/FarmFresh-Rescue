import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../config/api';
import { useAuth } from '../context/AuthContext';
import ProductCard from '../components/ProductCard';
import { COLORS, SHADOW } from '../theme/theme';

export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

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
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>
                {user?.role === 'admin' ? '🛡️ Admin' : user?.role === 'farmer' ? '👨‍🌾 Seller' : '🛒 Buyer'}
              </Text>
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
            <Text style={styles.quickPillText}>📈 Demand Trends</Text>
          </TouchableOpacity>
          {user?.role === 'farmer' && (
            <TouchableOpacity
              style={[styles.quickPill, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
              onPress={() => navigation.navigate('MeetAndSell')}
            >
              <Text style={styles.quickPillText}>🤝 Meet &amp; Sell</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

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
              />
            ))}
          </View>
        )}
      </ScrollView>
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
