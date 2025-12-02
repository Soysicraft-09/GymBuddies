import React from 'react';
import { BackHandler, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, SafeAreaView, Image, Pressable, StyleSheet, Platform, StatusBar, TextInput, ScrollView, Vibration } from 'react-native';
import { Keyboard } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { Asset } from 'expo-asset';
import { Picker } from '@react-native-picker/picker';

export default function Home({ route, navigation }) {
  const [kg, setKg] = React.useState('');
  const [lbs, setLbs] = React.useState('');
  const [showNotifications, setShowNotifications] = React.useState(false);
  const [showConfig, setShowConfig] = React.useState(false);
  // Eliminamos horas; solo minutos y segundos (inician en 0)
  const [timerMinutes, setTimerMinutes] = React.useState(0);
  const [timerSeconds, setTimerSeconds] = React.useState(0);
  const [timerRunning, setTimerRunning] = React.useState(false);
  const [timerElapsed, setTimerElapsed] = React.useState(0);
  const [alarmPlayed, setAlarmPlayed] = React.useState(false);
  const [pickersLocked, setPickersLocked] = React.useState(true);
  const alarmRef = React.useRef(null);
  const vibrationIntervalRef = React.useRef(null);
  const CARDIO_LAST_LOCKED_TIME_KEY = 'cardio:lastLockedTime';
  // Estado independiente para Descanso
  const [medMinutes, setMedMinutes] = React.useState(0);
  const [medSeconds, setMedSeconds] = React.useState(0);
  const [medRunning, setMedRunning] = React.useState(false);
  const [medElapsed, setMedElapsed] = React.useState(0);
  const [medAlarmPlayed, setMedAlarmPlayed] = React.useState(false);
  const [medPickersLocked, setMedPickersLocked] = React.useState(true);
  const DESCANSO_LAST_LOCKED_TIME_KEY = 'descanso:lastLockedTime';
  const formatTime = (total) => {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => n.toString().padStart(2, '0');
    // Si no hay horas, muestra MM:SS; si hay horas, muestra HH:MM:SS
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const totalSelectedSeconds = timerMinutes * 60 + timerSeconds;
  const medTotalSelectedSeconds = medMinutes * 60 + medSeconds;

  const startVibrationLoop = () => {
    if (vibrationIntervalRef.current) return; // ya corriendo
    if (Platform.OS === 'android') {
      // Patrón: 0ms delay, 800ms vibrar, 200ms pausa, repetir
      Vibration.vibrate([0, 800, 200], true);
      vibrationIntervalRef.current = 'android-loop';
    } else {
      // iOS no soporta repeat; aproximamos con intervalos
      vibrationIntervalRef.current = setInterval(() => {
        Vibration.vibrate(700);
      }, 1000);
    }
  };

  const stopVibrationLoop = () => {
    if (!vibrationIntervalRef.current) return;
    if (Platform.OS === 'android') {
      Vibration.cancel();
    } else {
      clearInterval(vibrationIntervalRef.current);
    }
    vibrationIntervalRef.current = null;
  };

  // Conversión: 1 kg = 2.20462 lbs
  const handleKgChange = (value) => {
    setKg(value);
    const num = parseFloat(value);
    if (!isNaN(num)) {
      setLbs((num * 2.20462).toFixed(2));
    } else {
      setLbs('');
    }
  };
  const handleLbsChange = (value) => {
    setLbs(value);
    const num = parseFloat(value);
    if (!isNaN(num)) {
      setKg((num / 2.20462).toFixed(2));
    } else {
      setKg('');
    }
  };
  React.useEffect(() => {
    const backAction = () => {
      // Bloquea el botón físico de volver
      return true;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, []);
  const { username = "Usuario" } = route?.params || {};
  const [showBox, setShowBox] = React.useState(false);
  const [showEjercicios, setShowEjercicios] = React.useState(false);
  const [showMenu, setShowMenu] = React.useState(false);
  const [showComida, setShowComida] = React.useState(false);
  const [showLogros, setShowLogros] = React.useState(false);
  const [showSocial, setShowSocial] = React.useState(false);
  const [showRun, setShowRun] = React.useState(false);
  const handleOpenRun = async () => {
    // Cargar último tiempo bloqueado si existe; si no, iniciar en 00:00
    try {
      const saved = await AsyncStorage.getItem(CARDIO_LAST_LOCKED_TIME_KEY);
      if (saved) {
        const { minutes, seconds } = JSON.parse(saved);
        if (Number.isInteger(minutes) && Number.isInteger(seconds)) {
          setTimerMinutes(minutes);
          setTimerSeconds(seconds);
        } else {
          setTimerMinutes(0);
          setTimerSeconds(0);
        }
      } else {
        setTimerMinutes(0);
        setTimerSeconds(0);
      }
    } catch (e) {
      setTimerMinutes(0);
      setTimerSeconds(0);
    }
    setTimerRunning(false);
    setTimerElapsed(0);
    setAlarmPlayed(false);
    setPickersLocked(true);
    setShowRun(true);
  };

  const handleOpenMeditation = async () => {
    // Cargar último tiempo bloqueado si existe; si no, 00:00
    try {
      const saved = await AsyncStorage.getItem(DESCANSO_LAST_LOCKED_TIME_KEY);
      if (saved) {
        const { minutes, seconds } = JSON.parse(saved);
        if (Number.isInteger(minutes) && Number.isInteger(seconds)) {
          setMedMinutes(minutes);
          setMedSeconds(seconds);
        } else {
          setMedMinutes(0);
          setMedSeconds(0);
        }
      } else {
        setMedMinutes(0);
        setMedSeconds(0);
      }
    } catch (e) {
      setMedMinutes(0);
      setMedSeconds(0);
    }
    setMedRunning(false);
    setMedElapsed(0);
    setMedAlarmPlayed(false);
    setMedPickersLocked(true);
    setShowMeditation(true);
  };

  const saveDescansoLockedTime = async (minutes, seconds) => {
    try {
      await AsyncStorage.setItem(DESCANSO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds }));
    } catch (e) { /* noop */ }
  };

  const saveLockedTime = async (minutes, seconds) => {
    try {
      await AsyncStorage.setItem(CARDIO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds }));
    } catch (e) {
      // noop
    }
  };
  const [showMeditation, setShowMeditation] = React.useState(false);
  const [showDumbbell, setShowDumbbell] = React.useState(false);
  const streak = 10; // Puedes cambiar esto por el valor real

  // Función para cerrar sesión y navegar a PantallaNueva
  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem('usuario');
      await AsyncStorage.removeItem('contraseña');
    } catch (e) {
      // Error al limpiar datos
    }
    if (typeof navigation !== 'undefined') {
      navigation.reset({
        index: 0,
        routes: [{ name: 'PantallaNueva' }],
      });
    }
  };

  const iconSize = Platform.OS === 'android' ? 18 : 22;

  // Pre-carga del asset de audio para asegurar que Metro lo incluya
  React.useEffect(() => {
    (async () => {
      try {
        await Asset.loadAsync([require('./assets/alarm.mp3')]);
      } catch (e) {
        // Si falla, el catch de playAlarm mostrará alerta también
      }
    })();
  }, []);

  React.useEffect(() => {
    let interval = null;
    if (showRun && timerRunning) {
      interval = setInterval(() => {
        setTimerElapsed((prev) => prev + 1);
      }, 1000);
    } else if (!timerRunning) {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [timerRunning, showRun]);

  // Descanso: tick del temporizador
  React.useEffect(() => {
    let interval = null;
    if (showMeditation && medRunning) {
      interval = setInterval(() => {
        setMedElapsed((prev) => prev + 1);
      }, 1000);
    } else if (!medRunning) {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [medRunning, showMeditation]);

  React.useEffect(() => {
    if (timerRunning && totalSelectedSeconds > 0 && timerElapsed === totalSelectedSeconds && !alarmPlayed) {
      playAlarm();
      setAlarmPlayed(true);
      Alert.alert('¡Tiempo cumplido!', 'El temporizador ha llegado al tiempo seleccionado.');
    }
  }, [timerElapsed, totalSelectedSeconds, timerRunning, alarmPlayed]);

  // Descanso: disparo de alarma
  React.useEffect(() => {
    if (medRunning && medTotalSelectedSeconds > 0 && medElapsed === medTotalSelectedSeconds && !medAlarmPlayed) {
      playAlarm();
      setMedAlarmPlayed(true);
      Alert.alert('¡Tiempo cumplido!', 'El temporizador de descanso ha llegado al tiempo seleccionado.');
    }
  }, [medElapsed, medTotalSelectedSeconds, medRunning, medAlarmPlayed]);

  const prepareAlarmSound = async () => {
    try {
      const module = require('./assets/alarm.mp3');
      await Asset.fromModule(module).downloadAsync();
      if (!alarmRef.current) {
        // Crear el sonido en loop con volumen 0 y empezar a reproducir para "desbloquear" autoplay
        const asset = Asset.fromModule(module);
        await asset.downloadAsync();
        const source = asset.localUri ? { uri: asset.localUri } : module;
        const { sound } = await Audio.Sound.createAsync(source, { isLooping: true, volume: 0.0 });
        alarmRef.current = sound;
      }
      try {
        // Mantener reproducción en volumen 0 (no pausar), listo para subir volumen en el momento de la alarma
        await alarmRef.current.playAsync();
        await alarmRef.current.setIsMutedAsync(false);
        await alarmRef.current.setVolumeAsync(0.0);
      } catch {}
    } catch (e) {
      // No bloquear flujo si falla la preparación
    }
  };

  const playAlarm = async () => {
    try {
      // Configuración mínima y segura en iOS/Android para evitar errores de validación
      if (Platform.OS === 'ios') {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
        });
      } else {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
          shouldDuckAndroid: true,
          playThroughEarpieceAndroid: false,
        });
      }

      const module = require('./assets/alarm.mp3');
      // Reutiliza sonido si ya está preparado, si no, créalo con fallback a localUri
      if (!alarmRef.current) {
        try { await Asset.fromModule(module).downloadAsync(); } catch {}
        const asset = Asset.fromModule(module);
        const source = asset.localUri ? { uri: asset.localUri } : module;
        const { sound } = await Audio.Sound.createAsync(source, { isLooping: true, volume: 1.0 });
        alarmRef.current = sound;
      }
      await alarmRef.current.setIsMutedAsync(false);
      await alarmRef.current.setVolumeAsync(1.0);
      await alarmRef.current.setPositionAsync(0);
      try {
        await alarmRef.current.playAsync();
      } catch (playErr) {
        Alert.alert('Error al reproducir', `Se cargó el audio pero no se pudo iniciar la reproducción. Detalle: ${String(playErr && playErr.message || playErr)}`);
      }

      startVibrationLoop();
    } catch (e) {
      // Si no hay sonido (por falta del archivo), al menos vibra en loop
      const msg = (e && e.message) ? e.message : String(e);
      Alert.alert('Audio no disponible', `No se pudo reproducir assets/alarm.mp3. Verifica el archivo y reinicia el bundler. Detalle: ${msg}`);
      startVibrationLoop();
    }
  };

  // (El botón de prueba de sonido fue retirado a petición del usuario)

  const stopAlarm = async () => {
    try {
      if (alarmRef.current) {
        await alarmRef.current.stopAsync();
        await alarmRef.current.unloadAsync();
        alarmRef.current = null;
      }
      stopVibrationLoop();
    } catch (e) {
      // noop
    }
  };

  const handleStartTimer = () => {
    setTimerRunning(true);
    setAlarmPlayed(false);
    setTimerElapsed(0);
    // Preparar sonido en el gesto del usuario (mejora autoplay en web)
    prepareAlarmSound();
  };
  const handleCloseRun = async () => {
    // Si está bloqueado, guardar último tiempo
    if (pickersLocked) {
      await saveLockedTime(timerMinutes, timerSeconds);
    }
    setShowRun(false);
    setTimerRunning(false);
    setTimerElapsed(0);
    setAlarmPlayed(false);
    stopAlarm();
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeTop} />
      <View style={styles.container}>
        <View style={styles.menuBar}>
          <View style={styles.menuIconContainer}>
            <Image source={require('./assets/FueguitoFuertote.png')} style={styles.menuIcon} />
            <Text style={styles.streakNumber}>{streak}</Text>
          </View>
          <Text style={styles.menuTitle}>GymBuddies</Text>
          <View style={styles.menuIconsRight}>
            <Pressable style={styles.iconCircleTranslucent} onPress={handleOpenRun}>
              <MaterialCommunityIcons name="run-fast" size={iconSize} color="#FA6F2A" />
            </Pressable>
            <Pressable style={styles.iconCircleTranslucent} onPress={handleOpenMeditation}>
              <MaterialCommunityIcons name="meditation" size={iconSize} color="#FA6F2A" />
            </Pressable>
            <Pressable style={styles.iconCircleTranslucent} onPress={() => setShowDumbbell(true)}>
              <FontAwesome5 name="dumbbell" size={iconSize} color="#FA6F2A" />
            </Pressable>
          </View>
        </View>

        <View style={styles.menuFloatingContainer}>
          <Pressable style={styles.iconCircle} onPress={() => setShowMenu(true)}>
            <MaterialCommunityIcons name="dots-vertical" size={28} color="#FA6F2A" />
          </Pressable>
        </View>

        {/* Welcome Bar */}
        <View style={styles.welcomeBarContainer}>
          <View style={styles.welcomeBarGradient}>
            <MaterialCommunityIcons name="star-four-points" size={28} color="#FFD700" style={{marginRight: 8}} />
            <Text style={styles.welcomeText}>
              Bienvenido <Text style={styles.username}>{username}</Text>, te encuentras en el día <Text style={styles.streakHighlight}>{streak}</Text> de la racha
            </Text>
            <MaterialCommunityIcons name="fire" size={28} color="#FA6F2A" style={{marginLeft: 8}} />
          </View>
        </View>

        {/* Central Rutinas and Ejercicios Buttons */}
        <View style={styles.rutinasContainerRow}>
          <Pressable style={styles.ejerciciosButton} onPress={() => navigation.navigate('Rutinas')}>
            <MaterialCommunityIcons name="clipboard-list" size={28} color="#fff" style={{marginBottom: 8}} />
            <Text style={styles.ejerciciosText}>Rutinas</Text>
          </Pressable>
          <Pressable style={styles.ejerciciosButton} onPress={() => navigation.navigate('Ejercicios')}>
            <MaterialCommunityIcons name="dumbbell" size={28} color="#fff" style={{marginBottom: 8}} />
            <Text style={styles.ejerciciosText}>Ejercicios</Text>
          </Pressable>
        </View>
        <View style={styles.socialContainerRow}>
          <Pressable style={styles.ejerciciosButton} onPress={() => navigation.navigate('Comida')}>
            <MaterialCommunityIcons name="food-apple" size={28} color="#fff" style={{marginBottom: 8}} />
            <Text style={styles.ejerciciosText}>Comida</Text>
          </Pressable>
          <Pressable style={styles.ejerciciosButton} onPress={() => navigation.navigate('Logros')}>
            <MaterialCommunityIcons name="trophy" size={28} color="#fff" style={{marginBottom: 8}} />
            <Text style={styles.ejerciciosText}>Logros</Text>
          </Pressable>
        </View>
        <View style={{flexDirection: 'row', justifyContent: 'center', alignItems: 'center', width: '100%', marginBottom: 24}}>
            <View style={styles.socialButtonContainer}>
            <Pressable style={styles.socialButton} onPress={() => navigation.navigate('Social')}>
              <MaterialCommunityIcons name="account-group" size={28} color="#fff" style={{marginBottom: 8}} />
              <Text style={styles.socialButtonText}>Social</Text>
            </Pressable>
          </View>
          <View style={styles.sideBox} />
        </View>
  

        {/* Modal for Social removed: now a dedicated screen */}

        {/* Modal for Rutinas */}
        {showBox && (
          <View style={styles.modalOverlay}>
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Rutinas</Text>
              <Text style={styles.modalText}>Aquí iría el contenido de las rutinas.</Text>
              <Pressable style={styles.closeButton} onPress={() => setShowBox(false)}>
                <Text style={styles.closeButtonText}>Cerrar</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Modal for Ejercicios */}
        {/* Modal de Ejercicios eliminado: ahora es una pantalla dedicada */}

        {/* Modal for Comida */}
        {/* Modal de Comida eliminado: ahora es una pantalla dedicada */}

        {/* Modal for Logros */}
        {/* Modal for Run-fast icon */}
        {/* Modal for Meditation icon */}
        {showMeditation && (
          <View style={styles.modalOverlay}>
            <Pressable
              style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
              onPress={() => {
                if (medPickersLocked) {
                  saveDescansoLockedTime(medMinutes, medSeconds);
                }
                setShowMeditation(false);
                setMedRunning(false);
                setMedElapsed(0);
                setMedAlarmPlayed(false);
                stopAlarm();
              }}
            />
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Descanso</Text>
              {!medRunning && (
                <View
                  style={{position: 'absolute', top: 20, left: -5, right: 0, zIndex: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', margin: 0, padding: 0}}
                  pointerEvents={medPickersLocked ? 'none' : 'auto'}
                >
                  <View style={{flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: 12}}>
                    <Picker
                      selectedValue={medMinutes.toString()}
                      style={{width: 100, height: 140}}
                      itemStyle={{fontSize: 22, color: '#061E31'}}
                      onValueChange={(itemValue) => setMedMinutes(Number(itemValue))}>
                      {[...Array(60).keys()].map((m) => (
                        <Picker.Item key={m} label={m.toString().padStart(2, '0')} value={m.toString()} />
                      ))}
                    </Picker>
                    <Text style={{fontSize: 16, color: '#061E31', marginLeft: 8, marginBottom: 8}}>min</Text>
                  </View>
                  <View style={{flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: 12}}>
                    <Picker
                      selectedValue={medSeconds.toString()}
                      style={{width: 100, height: 140}}
                      itemStyle={{fontSize: 22, color: '#061E31'}}
                      onValueChange={(itemValue) => setMedSeconds(Number(itemValue))}>
                      {[...Array(60).keys()].map((s) => (
                        <Picker.Item key={s} label={s.toString().padStart(2, '0')} value={s.toString()} />
                      ))}
                    </Picker>
                    <Text style={{fontSize: 16, color: '#061E31', marginLeft: 8, marginBottom: 8}}>seg</Text>
                  </View>
                </View>
              )}
              {medRunning ? (
                <View style={styles.cardioSpacer}>
                  <Text style={{fontSize: 48, fontWeight: 'bold', color: '#061E31'}}>{formatTime(medElapsed)}</Text>
                </View>
              ) : (
                <View style={styles.cardioSpacer} />
              )}
              <View style={{flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 16}}>
                {!medRunning && (
                  <>
                    <Pressable
                      style={[styles.closeButton, {backgroundColor: '#4CAF50', flex: 1}]}
                      onPress={() => {
                        setMedRunning(true);
                        setMedAlarmPlayed(false);
                        setMedElapsed(0);
                        prepareAlarmSound();
                      }}
                    >
                      <Text style={{color: '#fff', fontWeight: 'bold'}}>Iniciar</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.closeButton, {marginLeft: 12, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#EEEEEE'}]}
                      onPress={async () => {
                        const next = !medPickersLocked;
                        setMedPickersLocked(next);
                        if (next) {
                          await saveDescansoLockedTime(medMinutes, medSeconds);
                        }
                      }}
                      accessibilityLabel={medPickersLocked ? 'Desbloquear tiempo' : 'Bloquear tiempo'}
                    >
                      <MaterialCommunityIcons name={medPickersLocked ? 'lock' : 'lock-open-variant'} size={22} color={medPickersLocked ? '#555' : '#1976D2'} />
                    </Pressable>
                  </>
                )}
                {medRunning && (
                  <Pressable style={[styles.closeButton, {backgroundColor: '#E53935', flex: 1}]} onPress={() => { setMedRunning(false); stopAlarm(); }}>
                    <Text style={{color: '#fff', fontWeight: 'bold'}}>Parar</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        )}
        {/* Modal for Dumbbell icon */}
        {showDumbbell && (
          <View style={styles.modalOverlay}>
            {/* Fondo: toca fuera para cerrar */}
            <Pressable
              style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
              onPress={() => setShowDumbbell(false)}
            />
            <View style={[styles.modalBox, { minHeight: 240 }]}>
              <Text style={styles.modalTitle}>Conversor</Text>
              <View style={{marginVertical: 16, alignItems: 'center'}}>
                <Text style={{fontSize: 18, marginBottom: 8}}>Kilogramos (kg):</Text>
                <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 8}}>
                  <TextInput
                    style={{borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 8, fontSize: 18, backgroundColor: '#fff', width: '50%'}}
                    keyboardType="numeric"
                    value={kg}
                    onChangeText={handleKgChange}
                    placeholder="0"
                  />
                  <Text style={{marginLeft: 12, fontSize: 18, minWidth: 40, textAlign: 'right'}}>kg</Text>
                </View>
                <Text style={{fontSize: 18, marginVertical: 8}}>Libras (lbs):</Text>
                <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 8}}>
                  <TextInput
                    style={{borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 8, fontSize: 18, backgroundColor: '#fff', width: '50%'}}
                    keyboardType="numeric"
                    value={lbs}
                    onChangeText={handleLbsChange}
                    placeholder="0"
                  />
                  <Text style={{marginLeft: 12, fontSize: 18, minWidth: 40, textAlign: 'right'}}>lbs</Text>
                </View>
                <View style={{alignItems: 'center', marginTop: 16}}>
                  <Pressable onPress={Keyboard.dismiss}>
                    <MaterialCommunityIcons name="check" size={32} color="#4CAF50" />
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        )}
        {showRun && (
          <View style={styles.modalOverlay}>
            {/* Fondo: toca fuera para cerrar */}
            <Pressable
              style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
              onPress={handleCloseRun}
            />
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Cardio</Text>
              {!timerRunning && (
                <View
                  style={{position: 'absolute', top: 20, left: -5, right: 0, zIndex: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', margin: 0, padding: 0}}
                  pointerEvents={pickersLocked ? 'none' : 'auto'}
                >
                  <View style={{flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: 12}}>
                    <Picker
                      selectedValue={timerMinutes.toString()}
                      style={{width: 100, height: 140}}
                      itemStyle={{fontSize: 22, color: '#061E31'}}
                      onValueChange={(itemValue) => setTimerMinutes(Number(itemValue))}>
                      {[...Array(60).keys()].map((m) => (
                        <Picker.Item key={m} label={m.toString().padStart(2, '0')} value={m.toString()} />
                      ))}
                    </Picker>
                    <Text style={{fontSize: 16, color: '#061E31', marginLeft: 8, marginBottom: 8}}>min</Text>
                  </View>
                  <View style={{flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: 12}}>
                    <Picker
                      selectedValue={timerSeconds.toString()}
                      style={{width: 100, height: 140}}
                      itemStyle={{fontSize: 22, color: '#061E31'}}
                      onValueChange={(itemValue) => setTimerSeconds(Number(itemValue))}>
                      {[...Array(60).keys()].map((s) => (
                        <Picker.Item key={s} label={s.toString().padStart(2, '0')} value={s.toString()} />
                      ))}
                    </Picker>
                    <Text style={{fontSize: 16, color: '#061E31', marginLeft: 8, marginBottom: 8}}>seg</Text>
                  </View>
                </View>
              )}
              {timerRunning ? (
                <View style={styles.cardioSpacer}>
                  <Text style={{fontSize: 48, fontWeight: 'bold', color: '#061E31'}}>{formatTime(timerElapsed)}</Text>
                </View>
              ) : (
                <View style={styles.cardioSpacer} />
              )}
              <View style={{flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 16}}>
                {!timerRunning && (
                  <>
                    <Pressable style={[styles.closeButton, {backgroundColor: '#4CAF50', flex: 1}]} onPress={handleStartTimer}>
                      <Text style={{color: '#fff', fontWeight: 'bold'}}>Iniciar</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.closeButton, {marginLeft: 12, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#EEEEEE'}]}
                      onPress={async () => {
                        const next = !pickersLocked;
                        setPickersLocked(next);
                        if (next) {
                          // Si se bloquea, guardar el tiempo elegido
                          await saveLockedTime(timerMinutes, timerSeconds);
                        }
                      }}
                      accessibilityLabel={pickersLocked ? 'Desbloquear tiempo' : 'Bloquear tiempo'}
                    >
                      <MaterialCommunityIcons name={pickersLocked ? 'lock' : 'lock-open-variant'} size={22} color={pickersLocked ? '#555' : '#1976D2'} />
                    </Pressable>
                  </>
                )}
                {timerRunning && (
                  <Pressable style={[styles.closeButton, {backgroundColor: '#E53935', flex: 1}]} onPress={() => { setTimerRunning(false); stopAlarm(); }}>
                    <Text style={{color: '#fff', fontWeight: 'bold'}}>Parar</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        )}
        {/* Modal for Logros removed: now a dedicated screen */}

        {/* Modal for Menu (three dots) */}
        {showMenu && (
          <View style={styles.modalOverlay}>
            {/* Fondo: toca fuera para cerrar */}
            <Pressable
              style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
              onPress={() => setShowMenu(false)}
            />
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Menú</Text>
              <View style={styles.menuOptionsContainer}>
                <Pressable style={styles.menuOption} onPress={() => setShowNotifications(true)}>
                  <MaterialCommunityIcons name="bell-outline" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                  <Text style={styles.menuOptionText}>Notificaciones</Text>
                </Pressable>
                <Pressable style={styles.menuOption} onPress={() => setShowConfig(true)}>
                  <MaterialCommunityIcons name="cog-outline" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                  <Text style={styles.menuOptionText}>Configuración</Text>
                </Pressable>
                <Pressable style={styles.menuOption} onPress={handleLogout}>
                  <MaterialCommunityIcons name="logout" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                  <Text style={styles.menuOptionText}>Salir</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* Modal para Notificaciones */}
        {showNotifications && (
          <View style={styles.modalOverlay}>
            <View style={[styles.modalBox, { minHeight: 350 }]}>
              <Text style={styles.modalTitle}>Notificaciones</Text>
              <Text style={styles.modalText}>Aquí iría el contenido de notificaciones.</Text>
              <Pressable style={styles.closeButton} onPress={() => setShowNotifications(false)}>
                <Text style={styles.closeButtonText}>Cerrar</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Modal para Configuración */}
        {showConfig && (
          <View style={styles.modalOverlay}>
            <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setShowConfig(false)} />
            <View style={[styles.modalBox, { minHeight: 240 }]}>
              <Text style={styles.modalTitle}>Configuración</Text>
              <View style={styles.menuOptionsContainer}>
                <Pressable style={styles.menuOption} onPress={() => setShowConfig(false)}>
                  <MaterialCommunityIcons name="account" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                  <Text style={styles.menuOptionText}>Cuenta</Text>
                </Pressable>
                <Pressable style={styles.menuOption} onPress={() => setShowConfig(false)}>
                  <MaterialCommunityIcons name="database" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                  <Text style={styles.menuOptionText}>Datos</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // ...existing styles...
  socialButtonContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 24,
    paddingLeft: 0,
    marginLeft: -115,
  },
  sideBox: {
    backgroundColor: '#123C5D',
    width: 150,
    height: 125,
    borderRadius: 24,
    marginLeft: -100,
    marginTop: -22,
  },
  ejerciciosButton: {
    backgroundColor: '#FA6F2A',
    borderRadius: 24,
    width: 150,
    height: 125,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    marginLeft: 3,
  },
  ejerciciosText: {
    color: '#fff',
    fontSize: 25,
    fontWeight: 'bold',
    letterSpacing: 1.5,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 3,
  },
  socialContainerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 0,
    marginBottom: 24,
    gap: 16,
    width: '100%',
  },
  rutinasContainerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 24,
    gap: 16,
    width: '100%',
  },
  socialButton: {
    backgroundColor: '#FA6F2A',
    borderRadius: 24,
    width: 150,
    height: 125,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  socialButtonText: {
    color: '#fff',
    fontSize: 25,
    fontWeight: 'bold',
    letterSpacing: 1.5,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 3,
  },

// ...existing styles...
  menuFloatingContainer: {
    position: 'absolute',
    bottom: 80,
    right: 24,
    zIndex: 50,
  },
  menuOptionsContainer: {
    width: '100%',
    marginTop: 12,
    marginBottom: 12,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 18,
    marginBottom: 10,
    elevation: 2,
  },
  menuOptionText: {
    fontSize: 18,
    color: '#061E31',
    fontWeight: 'bold',
  },
  root: {
    flex: 1,
    backgroundColor: '#061E31',
  },
  safeTop: {
    backgroundColor: '#061E31',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  container: {
    flex: 1,
    backgroundColor: '#0E2F4A',
  },
  menuBar: {
    width: '100%',
    height: 48,
    backgroundColor: '#061E31',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 0,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  menuIconContainer: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'absolute',
    left: 16,
    top: -8,
    height: '100%',
  },
  menuIcon: {
    width: 38,
    height: 38,
    resizeMode: 'contain',
    marginTop: 0,
    marginBottom: -4,
  },
  streakNumber: {
    color: '#FA6F2A',
    fontWeight: 'bold',
    fontSize: 18,
    marginTop: 0,
    marginBottom: 0,
  },
  menuTitle: {
    color: '#FA6F2A',
    fontSize: 30,
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    position: 'absolute',
    left: 60,
    top: 5,
  },
  menuIconsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    right: 0,
    top: 0,
    height: '100%',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  iconCircleTranslucent: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(220,220,220,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  welcomeBarContainer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 12,
  },
  welcomeBarGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#123C5D',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 22,
    width: '92%',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  welcomeText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 3,
  },
  username: {
    color: '#FFD700',
    fontWeight: 'bold',
    fontSize: 18,
  },
  streakHighlight: {
    color: '#FA6F2A',
    fontWeight: 'bold',
    fontSize: 18,
  },
  rutinasContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 10,
  },
  verticalDotsContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
    height: '100%',
  },
  rutinasButton: {
    backgroundColor: '#FA6F2A',
    borderRadius: 16,
    paddingVertical: 24,
    paddingHorizontal: 48,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    marginLeft: 18,
  },
  rutinasText: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 3,
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  modalBox: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    width: '80%',
    elevation: 10,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#FA6F2A',
  },
  modalText: {
    fontSize: 16,
    color: '#333',
    marginBottom: 24,
    textAlign: 'center',
  },
  closeButton: {
    backgroundColor: '#FA6F2A',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  cardioSpacer: {
    width: '100%',
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardioTopArea: {
    width: '100%',
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 8,
  },

  sideWelcomeContainer: {
    backgroundColor: '#123C5D',
    borderRadius: 24,
    width: 150,
    height: 125,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    marginLeft: 16,
  },
  sideWelcomeText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowRadius: 3,
  },
  pickerContainer: {
    position: 'absolute',
    top: 20,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    margin: 0,
    padding: 0,
  },
  pickerLabel: {
    color: '#fff',
    fontSize: 18,
    marginHorizontal: 8,
  },
});
