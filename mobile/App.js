import React, { useState } from 'react';
import { TouchableOpacity, Text, View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { LanguageProvider } from './src/context/LanguageContext';
import AppNavigator from './src/navigation/AppNavigator';
import FullWebsiteAppScreen from './src/screens/FullWebsiteAppScreen';
import { COLORS } from './src/theme/theme';

export default function App() {
  // Default: Native React Native Mobile App (full website feature parity in native UI)
  // Users can also toggle into WebView mode anytime if needed.
  const [mode, setMode] = useState('native'); // 'native' | 'fullweb'

  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <StatusBar style="light" backgroundColor="#14532d" />
        {mode === 'fullweb' ? (
          <FullWebsiteAppScreen onSwitchToNative={() => setMode('native')} />
        ) : (
          <AuthProvider>
            <View style={{ flex: 1 }}>
              <AppNavigator />
              <TouchableOpacity
                style={styles.switchBackPill}
                onPress={() => setMode('fullweb')}
                activeOpacity={0.85}
              >
                <Text style={styles.switchBackText}>🌐 Web Mode</Text>
              </TouchableOpacity>
            </View>
          </AuthProvider>
        )}
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  switchBackPill: {
    position: 'absolute',
    right: 12,
    bottom: 72,
    backgroundColor: 'rgba(20, 83, 45, 0.9)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    elevation: 5,
  },
  switchBackText: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
});
