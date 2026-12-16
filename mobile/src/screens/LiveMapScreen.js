import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { apiRequest } from '../config/api';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, SHADOW } from '../theme/theme';

function buildLeafletHtml(farmers, buyers) {
  const fJson = JSON.stringify(farmers.slice(0, 60));
  const bJson = JSON.stringify(buyers.slice(0, 40));
  return `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    var map = L.map('map').setView([11.0168, 76.9558], 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap'
    }).addTo(map);
    var farmers = ${fJson};
    var buyers = ${bJson};
    farmers.forEach(function(f) {
      if (!f.lat || !f.lng) return;
      var color = f.urgency_level === 'Urgent Sale' ? '#ea580c' : '#16a34a';
      L.circleMarker([f.lat, f.lng], { radius: 8, color: color, fillColor: color, fillOpacity: 0.85 })
        .addTo(map)
        .bindPopup('<b>' + (f.crop_name || 'Produce') + '</b><br/>' + (f.farmer_name || '') + ' (' + (f.district || '') + ')<br/>₹' + f.price_per_unit + '/' + (f.unit || 'kg'));
    });
    buyers.forEach(function(b) {
      if (!b.lat || !b.lng) return;
      L.circleMarker([b.lat, b.lng], { radius: 7, color: '#0284c7', fillColor: '#0284c7', fillOpacity: 0.85 })
        .addTo(map)
        .bindPopup('<b>Buyer: ' + (b.name || '') + '</b><br/>' + (b.district || '') + (b.requirement_crop ? '<br/>Needs: ' + b.requirement_crop : ''));
    });
  </script>
</body>
</html>
`;
}

export default function LiveMapScreen({ navigation }) {
  const { tr } = useLanguage();
  const [data, setData] = useState({ farmers: [], buyers: [], districts: [] });
  const [viewMode, setViewMode] = useState('list'); // list | map
  const [district, setDistrict] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadMap = useCallback(async () => {
    try {
      const res = await apiRequest('/api/mobile/live-map');
      setData({
        farmers: res.farmers || [],
        buyers: res.buyers || [],
        districts: res.districts || [],
      });
    } catch (e) {
      Alert.alert('Map Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMap();
  }, [loadMap]);

  const filteredFarmers = data.farmers.filter(
    (f) => district === 'All' || (f.district || '').toLowerCase() === district.toLowerCase()
  );
  const filteredBuyers = data.buyers.filter(
    (b) => district === 'All' || (b.district || '').toLowerCase() === district.toLowerCase()
  );

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>🗺️ {tr('Tamil Nadu Live Harvest Map', 'தமிழ்நாடு நேரடி அறுவடை வரைபடம்')}</Text>
            <Text style={styles.sub}>
              {filteredFarmers.length} Farm Lots &bull; {filteredBuyers.length} Active Buyers
            </Text>
          </View>
          <View style={styles.modeToggle}>
            <TouchableOpacity
              style={[styles.modeBtn, viewMode === 'list' && styles.modeActive]}
              onPress={() => setViewMode('list')}
            >
              <Text style={[styles.modeText, viewMode === 'list' && { color: '#fff' }]}>List</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, viewMode === 'map' && styles.modeActive]}
              onPress={() => setViewMode('map')}
            >
              <Text style={[styles.modeText, viewMode === 'map' && { color: '#fff' }]}>Map</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ gap: 6 }}>
          {['All', 'Coimbatore', 'Madurai', 'Salem', 'Dindigul', 'Krishnagiri', 'Erode', 'Chennai'].map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.chip, district === d && styles.chipActive]}
              onPress={() => setDistrict(d)}
            >
              <Text style={[styles.chipText, district === d && { color: '#fff' }]}>{d}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      ) : viewMode === 'map' ? (
        <WebView
          originWhitelist={['*']}
          source={{ html: buildLeafletHtml(filteredFarmers, filteredBuyers) }}
          style={{ flex: 1 }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadMap(); }} />}
        >
          <Text style={styles.secTitle}>🌾 Active Farm Lots ({filteredFarmers.length})</Text>
          {filteredFarmers.map((f) => (
            <TouchableOpacity
              key={`f-${f.id}`}
              style={[styles.card, SHADOW]}
              onPress={() => navigation.navigate('ProductDetail', { listingId: f.id, initialItem: f })}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>
                  {f.urgency_level === 'Urgent Sale' ? '⚡ ' : '🌱 '}{f.crop_name}
                </Text>
                <Text style={styles.price}>₹{f.price_per_unit}/{f.unit}</Text>
              </View>
              <Text style={styles.meta}>👨‍🌾 {f.farmer_name} &bull; 📍 {f.village_town || f.district}, {f.district}</Text>
              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.mapBtn}
                  onPress={() => Linking.openURL(`https://maps.google.com/?q=${f.lat},${f.lng}`)}
                >
                  <Text style={styles.mapBtnText}>📍 Open in Maps</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}

          <Text style={[styles.secTitle, { marginTop: 12 }]}>🛒 Active Buyers ({filteredBuyers.length})</Text>
          {filteredBuyers.map((b) => (
            <View key={`b-${b.id}`} style={[styles.card, SHADOW]}>
              <Text style={styles.cardTitle}>{b.name} ({b.user_type || 'Buyer'})</Text>
              <Text style={styles.meta}>📍 {b.location || b.district}, {b.district}</Text>
              {!!b.requirement_crop && (
                <Text style={[styles.meta, { color: COLORS.buyerBlue, fontWeight: '700' }]}>
                  Needs: {b.requirement_crop} ({b.requirement_qty})
                </Text>
              )}
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { backgroundColor: '#fff', padding: 14, borderBottomWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  modeToggle: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 3 },
  modeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  modeActive: { backgroundColor: COLORS.primary },
  modeText: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: COLORS.primaryDeep },
  chipText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  secTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text, marginBottom: 8 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 10,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1 },
  price: { fontSize: 14, fontWeight: '900', color: COLORS.primaryDeep },
  meta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  actions: { flexDirection: 'row', marginTop: 8 },
  mapBtn: {
    backgroundColor: COLORS.buyerSoft, borderWidth: 1, borderColor: COLORS.buyerBorder,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  mapBtnText: { color: COLORS.buyerBlue, fontSize: 11, fontWeight: '800' },
});
