import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { PONTO_URL } from './config';

export default function PontoScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>PontoApp</Text>
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(PONTO_URL)}>
        <Text style={styles.link}>Abrir o sistema de ponto</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  title: { fontSize: 24, fontWeight: 'bold' },
  link: { fontSize: 16, color: '#166534', textDecorationLine: 'underline' },
});
