import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, Image, Alert, Platform, NativeModules, Keyboard, TouchableWithoutFeedback, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { useNavigation } from '@react-navigation/native';

export default function PantallaNueva() {
  const navigation = useNavigation();
  const [usuario, setUsuario] = React.useState("");
  const [contrasena, setContrasena] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  // URL de API (usar mismo túnel que Registro.js)
  const DEFAULT_OVERRIDE = 'https://patent-hanging-consultancy-cult.trycloudflare.com';
  const API_BASE = React.useMemo(() => {
  if (DEFAULT_OVERRIDE) return DEFAULT_OVERRIDE.trim();
    const fallback = Platform.select({
      ios: 'http://localhost:3000',
      android: 'http://10.0.2.2:3000',
      default: 'http://localhost:3000',
    });
    try {
      const scriptURL = NativeModules?.SourceCode?.scriptURL;
      if (scriptURL) {
        const m = scriptURL.match(/^https?:\/\/([^:]+):\d+/);
        const host = m && m[1];
        if (host && host !== 'localhost' && host !== '127.0.0.1') {
          return `http://${host}:3000`;
        }
      }
    } catch (_) {}
    return fallback;
  }, []);

  const handleLogin = async () => {
    if (!usuario || !contrasena) {
      Alert.alert('Campos requeridos', 'Usuario y contraseña son obligatorios.');
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: (usuario || '').trim(), password: (contrasena || '').trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      // Login exitoso
      navigation.reset({ index: 0, routes: [{ name: 'Home', params: { username: json?.user?.username || usuario } }] });
    } catch (e) {
      Alert.alert('Usuario o contraseña incorrectos');
    }
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.containerScroll} keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          <Text style={styles.title}>GymBuddies</Text>
          <View style={styles.box}>
            <Image source={require('./assets/FueguitoLogo.png')} style={styles.image} />
            <TextInput
              style={styles.input}
              placeholder="Usuario:"
              placeholderTextColor="#888"
              value={usuario}
              onChangeText={setUsuario}
            />
            <View style={styles.passwordContainer}>
              <TextInput
                style={[styles.input, { flex: 1, width: Platform.OS === 'android' ? 180 : 285 }]}
                placeholder="Contraseña:"
                placeholderTextColor="#888"
                secureTextEntry={!showPassword}
                value={contrasena}
                onChangeText={setContrasena}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                activeOpacity={0.7}
                onPressIn={() => setShowPassword(true)}
                onPressOut={() => setShowPassword(false)}
              >
                <MaterialCommunityIcons name={showPassword ? "eye" : "eye-off"} size={24} color="#888" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity>
              <Text style={styles.forgot}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.button} onPress={handleLogin}>
              <Text style={styles.buttonText}>Iniciar Sesión</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.registerButton]} onPress={() => navigation.navigate('Registro')}>
              <Text style={styles.buttonText}>Registrarse</Text>
            </TouchableOpacity>
          </View>
          <StatusBar style="light" />
        </View>
      </ScrollView>
    </TouchableWithoutFeedback>
  );
}
const styles = StyleSheet.create({
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '110%',
    marginBottom: 16,
  },
  eyeIcon: {
    padding: 8,
    marginLeft: -36,
    zIndex: 2,
    marginTop: -12,
  },
  container: {
    flex: 1,
    backgroundColor: '#061E31',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
    backgroundColor: '#061E31',
  },
  containerScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  title: {
    fontSize:50,
    fontWeight: 'bold',
    color: '#FA6F2A',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
  box: {
    width: 300,
    minHeight: 400,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 30,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    marginBottom: 20,
    marginTop: 10,
  },
  image: {
    width: 110,
    height: 110,
    resizeMode: 'cover',
  },
  input: {
  width: '110%',
    height: 48,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 10,
    paddingHorizontal: 16,
    marginBottom: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  forgot: {
    color: '#2575fc',
    fontSize: 14,
    alignSelf: 'flex-end',
    marginBottom: 18,
    marginTop: -8,
    textDecorationLine: 'underline',
  },
  button: {
    width: '100%',
    backgroundColor: '#FA6F2A',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#FA6F2A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  registerButton: {
    backgroundColor: '#FA6F2A',
    marginBottom: 0,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
});
