import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { STATUS_COLORS } from '../theme/theme';

export default function StatusBadge({ status, style }) {
  const palette = STATUS_COLORS[status] || { bg: '#f1f5f9', text: '#475569', border: '#e2e8f0' };
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg, borderColor: palette.border }, style]}>
      <Text style={[styles.text, { color: palette.text }]}>{status || 'Pending'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '800',
  },
});
