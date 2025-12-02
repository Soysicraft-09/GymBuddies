import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Image, Alert, Platform, Modal, NativeModules } from 'react-native';
import { Ionicons, MaterialIcons, FontAwesome5, FontAwesome } from '@expo/vector-icons';
export default function Registro({ navigation }) {
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [sexo, setSexo] = React.useState(''); // '1' = Hombre, '2' = Mujer (guardamos como número al enviar)
  const [edad, setEdad] = React.useState('');
  const [peso, setPeso] = React.useState('');
  const [altura, setAltura] = React.useState('');
  const [meta, setMeta] = React.useState(''); // '1'..'5'
  const [nivelActividad, setNivelActividad] = React.useState(''); // '1'..'4'
  const [diasEntrenamiento, setDiasEntrenamiento] = React.useState(''); // '1'..'7'

  // Estado para modales de selección
  const [openSexo, setOpenSexo] = React.useState(false);
  const [openMeta, setOpenMeta] = React.useState(false);
  const [openActividad, setOpenActividad] = React.useState(false);
  const [openDias, setOpenDias] = React.useState(false);
  // sin configuraciones adicionales

  // Opciones de selección
  const sexoOptions = [
    { label: 'Hombre', value: '1' },
    { label: 'Mujer', value: '2' },
  ];
  const metaOptions = [
    { label: '+ musculo', value: '1' },
    { label: 'Definición', value: '2' },
    { label: 'Mantenimiento', value: '3' },
    { label: '- peso', value: '4' },
    { label: '+ fuerza', value: '5' },
  ];
  const actividadOptions = [
    { label: 'Sedentario', value: '1' },
    { label: 'Ligero', value: '2' },
    { label: 'Moderado', value: '3' },
    { label: 'Activo', value: '4' },
    { label: 'Muy activo', value: '5' },
  ];
  const diasOptions = Array.from({ length: 7 }, (_, i) => ({ label: String(i + 1), value: String(i + 1) }));

  // Override por defecto para la URL del API (tu IP local)
  // URL del backend (túnel Cloudflare). Si cambia, actualiza aquí.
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
        // e.g., http://192.168.50.206:19000/index.bundle?platform=android&dev=true
        const m = scriptURL.match(/^https?:\/\/([^:]+):\d+/);
        const host = m && m[1];
        if (host && host !== 'localhost' && host !== '127.0.0.1') {
          return `http://${host}:3000`;
        }
      }
    } catch (_) {}
    return fallback;
  }, []);

  // sin UI de depuración

  const handleRegister = async () => {
    if (!email || !password || !username) {
      Alert.alert('Campos requeridos', 'Email, contraseña y usuario son obligatorios.');
      return;
    }
    const body = {
      email,
      password,
      username,
      sexo: sexo ? Number(sexo) : undefined,
      edad: edad ? Number(edad) : undefined,
      peso: peso ? Number(peso) : undefined,
      altura: altura ? Number(altura) : undefined,
      meta: meta ? Number(meta) : undefined,
      nivelActividad: nivelActividad ? Number(nivelActividad) : undefined,
      diasEntrenamiento: diasEntrenamiento ? Number(diasEntrenamiento) : undefined,
    };
    try {
      const res = await fetch(`${API_BASE}/usuarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      // Éxito: mostrar mensaje y volver a pantalla de inicio de sesión
      Alert.alert(
        'Registro exitoso',
        'Tu cuenta ha sido creada. Inicia sesión para continuar.',
        [
          {
            text: 'OK',
            onPress: () => {
              if (navigation && typeof navigation.reset === 'function') {
                navigation.reset({ index: 0, routes: [{ name: 'PantallaNueva' }] });
              }
            },
          },
        ]
      );
      // Limpia el formulario
      setEmail(''); setPassword(''); setUsername(''); setSexo(''); setEdad(''); setPeso(''); setAltura(''); setMeta(''); setNivelActividad(''); setDiasEntrenamiento('');
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContainer}>
        <StatusBar style="light" />
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Registro</Text>
          <Image source={require('./assets/FueguitoLogo.png')} style={styles.image} />
        </View>
        <View style={styles.box}>
          <Text style={styles.fieldLabel}>Correo electrónico</Text>
          <View style={styles.inputContainer}>
            <MaterialIcons name="email" size={28} color="#FA6F2A" style={styles.icon} />
            <TextInput style={styles.input} placeholder="Correo electrónico" placeholderTextColor="#666" keyboardType="email-address" value={email} onChangeText={setEmail} autoCapitalize="none" />
          </View>
          <Text style={styles.fieldLabel}>Contraseña</Text>
          <View style={styles.inputContainer}>
            <MaterialIcons name="lock" size={28} color="#FA6F2A" style={styles.icon} />
            <TextInput style={styles.input} placeholder="Contraseña" placeholderTextColor="#666" secureTextEntry value={password} onChangeText={setPassword} />
          </View>
          <Text style={styles.fieldLabel}>Usuario</Text>
          <View style={styles.inputContainer}>
            <FontAwesome name="user" size={28} color="#FA6F2A" style={styles.icon} />
            <TextInput style={styles.input} placeholder="Usuario" placeholderTextColor="#666" value={username} onChangeText={setUsername} />
          </View>
          <Text style={styles.fieldLabel}>Sexo</Text>
          <View style={styles.inputContainer}>
            <FontAwesome5 name="venus-mars" size={28} color="#FA6F2A" style={styles.icon} />
            <TouchableOpacity style={styles.select} onPress={() => setOpenSexo(true)}>
              <Text style={[styles.input, styles.selectText, !sexo && styles.placeholder]}> {sexo ? (sexoOptions.find(o => o.value === sexo)?.label) : 'sexo'} </Text>
          </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Edad</Text>
          <View style={styles.inputContainer}>
            <Ionicons name="calendar" size={28} color="#FA6F2A" style={styles.icon} />
            <TextInput
              style={styles.input}
              placeholder="Edad (años)"
              placeholderTextColor="#666"
              keyboardType="numeric"
              value={edad}
              onChangeText={(t) => setEdad(t.replace(/[^0-9]/g, ''))}
              maxLength={3}
            />
          </View>

          <Text style={styles.fieldLabel}>Peso</Text>
          <View style={styles.inputContainer}>
            <FontAwesome5 name="weight" size={28} color="#FA6F2A" style={styles.icon} />
            <TextInput
              style={styles.input}
              placeholder="Peso (kg)"
              placeholderTextColor="#666"
              keyboardType="numeric"
              value={peso}
              onChangeText={(t) => setPeso(t.replace(/[^0-9]/g, ''))}
              maxLength={3}
            />
          </View>

          <Text style={styles.fieldLabel}>Altura</Text>
          <View style={styles.inputContainer}>
            <FontAwesome5 name="ruler-vertical" size={28} color="#FA6F2A" style={styles.icon} />
            <TextInput
              style={styles.input}
              placeholder="Altura (cm)"
              placeholderTextColor="#666"
              keyboardType="numeric"
              value={altura}
              onChangeText={(t) => setAltura(t.replace(/[^0-9]/g, ''))}
              maxLength={3}
            />
          </View>

          <Text style={styles.fieldLabel}>Meta</Text>
          <View style={styles.inputContainer}>
            <FontAwesome5 name="flag" size={28} color="#FA6F2A" style={styles.icon} />
            <TouchableOpacity style={styles.select} onPress={() => setOpenMeta(true)}>
              <Text style={[styles.input, styles.selectText, !meta && styles.placeholder]}>
                {meta ? (metaOptions.find(o => o.value === meta)?.label) : 'meta'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Nivel de actividad</Text>
          <View style={styles.inputContainer}>
            <Ionicons name="calendar" size={28} color="#FA6F2A" style={styles.icon} />
            <TouchableOpacity style={styles.select} onPress={() => setOpenActividad(true)}>
              <Text style={[styles.input, styles.selectText, !nivelActividad && styles.placeholder]}>
                {nivelActividad ? (actividadOptions.find(o => o.value === nivelActividad)?.label) : 'nivel'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Días de entrenamiento</Text>
          <View style={styles.inputContainer}>
            <MaterialIcons name="event-note" size={28} color="#FA6F2A" style={styles.icon} />
            <TouchableOpacity style={styles.select} onPress={() => setOpenDias(true)}>
              <Text style={[styles.input, styles.selectText, !diasEntrenamiento && styles.placeholder]}>
                {diasEntrenamiento ? diasEntrenamiento : '(1-7)'}
              </Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.button} onPress={handleRegister}>
            <Text style={styles.buttonText}>REGISTRARSE</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Modal Sexo */}
      <Modal visible={openSexo} transparent animationType="fade" onRequestClose={() => setOpenSexo(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPressOut={() => setOpenSexo(false)}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}><Text style={styles.modalHeaderText}>Seleccionar sexo</Text></View>
            {sexoOptions.map((opt, idx) => (
              <React.Fragment key={opt.value}>
                <TouchableOpacity style={styles.option} onPress={() => { setSexo(opt.value); setOpenSexo(false); }}>
                  <Text style={styles.optionText}>{opt.label}</Text>
                </TouchableOpacity>
                {idx < sexoOptions.length - 1 && <View style={styles.optionDivider} />}
              </React.Fragment>
            ))}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setOpenSexo(false)}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modal Meta */}
      <Modal visible={openMeta} transparent animationType="fade" onRequestClose={() => setOpenMeta(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPressOut={() => setOpenMeta(false)}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}><Text style={styles.modalHeaderText}>Seleccionar meta</Text></View>
            {metaOptions.map((opt, idx) => (
              <React.Fragment key={opt.value}>
                <TouchableOpacity style={styles.option} onPress={() => { setMeta(opt.value); setOpenMeta(false); }}>
                  <Text style={styles.optionText}>{opt.label}</Text>
                </TouchableOpacity>
                {idx < metaOptions.length - 1 && <View style={styles.optionDivider} />}
              </React.Fragment>
            ))}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setOpenMeta(false)}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modal Nivel de actividad */}
      <Modal visible={openActividad} transparent animationType="fade" onRequestClose={() => setOpenActividad(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPressOut={() => setOpenActividad(false)}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}><Text style={styles.modalHeaderText}>Seleccionar nivel de actividad</Text></View>
            {actividadOptions.map((opt, idx) => (
              <React.Fragment key={opt.value}>
                <TouchableOpacity style={styles.option} onPress={() => { setNivelActividad(opt.value); setOpenActividad(false); }}>
                  <Text style={styles.optionText}>{opt.label}</Text>
                </TouchableOpacity>
                {idx < actividadOptions.length - 1 && <View style={styles.optionDivider} />}
              </React.Fragment>
            ))}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setOpenActividad(false)}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modal Días de entrenamiento */}
      <Modal visible={openDias} transparent animationType="fade" onRequestClose={() => setOpenDias(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPressOut={() => setOpenDias(false)}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}><Text style={styles.modalHeaderText}>Seleccionar días por semana</Text></View>
            {diasOptions.map((opt, idx) => (
              <React.Fragment key={opt.value}>
                <TouchableOpacity style={styles.option} onPress={() => { setDiasEntrenamiento(opt.value); setOpenDias(false); }}>
                  <Text style={styles.optionText}>{opt.label}</Text>
                </TouchableOpacity>
                {idx < diasOptions.length - 1 && <View style={styles.optionDivider} />}
              </React.Fragment>
            ))}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setOpenDias(false)}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    backgroundColor: '#061E31',
    alignItems: 'center',
    justifyContent: 'flex-start',
  paddingTop: 70,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    marginLeft: 8,
  },
  title: {
    fontSize: 60,
    fontWeight: 'bold',
    color: '#FA6F2A',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
    fontFamily: 'sans-serif',
  },image: {
    width: 110,
    height: 110,
    resizeMode: 'cover',
  },
  logo: {
    width: 40,
    height: 40,
    marginLeft: 8,
    resizeMode: 'contain',
  },
  box: {
  width: 300,
  backgroundColor: '#D9D9D9',
  borderRadius: 25,
  padding: 13,
  alignItems: 'center',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.2,
  shadowRadius: 7,
  marginBottom: 12,
  },
  fieldLabel: {
    width: '95%',
    color: '#222',
    fontWeight: 'bold',
    marginBottom: 6,
    marginTop: 4,
  },
  inputContainer: {
  flexDirection: 'row',
  alignItems: 'center',
  width: '95%',
  backgroundColor: '#E6E6E6',
  borderRadius: 21,
  marginBottom: 12,
  paddingVertical: 6,
  paddingHorizontal: 11,
  alignSelf: 'center',
  height: 48,
  },
  icon: {
  marginRight: 10,
  minWidth: 23,
  textAlign: 'center',
  },
  input: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#222',
    fontFamily: 'sans-serif',
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: 3,
  },
  inputFull: {
    width: '100%',
    backgroundColor: 'transparent',
    fontWeight: 'bold',
  },
  select: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    paddingTop: 2,
  },
  selectText: {
    paddingTop: 5,
  },
  selectText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#222',
    fontFamily: 'sans-serif',
  },
  placeholder: {
    color: '#222',
  },
  button: {
  backgroundColor: '#FA6F2A',
  borderRadius: 8,
  paddingVertical: 9,
  paddingHorizontal: 20,
  marginTop: 11,
  alignSelf: 'center',
  minWidth: 110,
  },
  buttonText: {
  color: '#fff',
  fontWeight: 'bold',
  fontSize: 14,
  textAlign: 'center',
  letterSpacing: 1,
  fontFamily: 'sans-serif',
  },
  // Modal selector styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    backgroundColor: '#fff',
    width: '80%',
    borderRadius: 12,
    paddingVertical: 8,
    maxHeight: '60%',
  },
  option: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  optionText: {
    fontSize: 16,
    color: '#222',
  },
  optionDivider: {
    height: 1,
    backgroundColor: '#eee',
  },
  modalHeader: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  modalHeaderText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#222',
  },
  modalCancel: {
    padding: 12,
    alignItems: 'center',
  },
  modalCancelText: {
    color: '#FA6F2A',
    fontWeight: 'bold',
  },
});
