import React from 'react';
import { View, Text, SafeAreaView, Image, Pressable, StyleSheet, Platform, StatusBar, TextInput, Alert, Vibration } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';
import { Asset } from 'expo-asset';
import { Picker } from '@react-native-picker/picker';

export default function Rutinas({ navigation }) {
  const iconSize = Platform.OS === 'android' ? 18 : 22;
  // Base de API (igual que en Ejercicios)
  const DEFAULT_OVERRIDE = 'https://patent-hanging-consultancy-cult.trycloudflare.com';
  const [apiBase] = React.useState(() => {
    if (DEFAULT_OVERRIDE) return DEFAULT_OVERRIDE.trim();
    return 'http://localhost:3000';
  });
  const [firstRoutine, setFirstRoutine] = React.useState(null);
  const [routineError, setRoutineError] = React.useState('');
  const [registros, setRegistros] = React.useState([]);
  const [showMenu, setShowMenu] = React.useState(false);
  const [showNotifications, setShowNotifications] = React.useState(false);
  const [showConfig, setShowConfig] = React.useState(false);
  const [showRun, setShowRun] = React.useState(false);
  const [showMeditation, setShowMeditation] = React.useState(false);
  const [showDumbbell, setShowDumbbell] = React.useState(false);
  const [showDeleteModal, setShowDeleteModal] = React.useState(false);
  const [selectedToDelete, setSelectedToDelete] = React.useState('');
  const [kg, setKg] = React.useState('');
  const [lbs, setLbs] = React.useState('');
  const streak = 10; // Puedes cambiar esto por el valor real

  // Cardio: estado (solo minutos y segundos)
  const [timerMinutes, setTimerMinutes] = React.useState(0);
  const [timerSeconds, setTimerSeconds] = React.useState(0);
  const [timerRunning, setTimerRunning] = React.useState(false);
  const [timerElapsed, setTimerElapsed] = React.useState(0);
  const [alarmPlayed, setAlarmPlayed] = React.useState(false);
  const [pickersLocked, setPickersLocked] = React.useState(true);
  const alarmRef = React.useRef(null);
  const vibrationIntervalRef = React.useRef(null);
  const CARDIO_LAST_LOCKED_TIME_KEY = 'cardio:lastLockedTime';

  // Descanso: estado independiente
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
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const totalSelectedSeconds = timerMinutes * 60 + timerSeconds;
  const medTotalSelectedSeconds = medMinutes * 60 + medSeconds;

  const startVibrationLoop = () => {
    if (vibrationIntervalRef.current) return;
    if (Platform.OS === 'android') {
      Vibration.vibrate([0, 800, 200], true);
      vibrationIntervalRef.current = 'android-loop';
    } else {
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

  // Pre-carga del asset de audio para asegurar inclusión
  React.useEffect(() => {
    (async () => {
      try {
        await Asset.loadAsync([require('./assets/alarm.mp3')]);
      } catch (e) {
        // noop
      }
    })();
  }, []);

  // Cargar primer registro de rutinas
  React.useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${apiBase}/rutinas/first`);
        const json = await res.json().catch(() => ({}));
        if (res.ok && json && json.ok) {
          setFirstRoutine(json.item || null);
        } else {
          setFirstRoutine(null);
          setRoutineError('No se pudo obtener rutinas');
        }
      } catch (e) {
        setRoutineError(String(e && e.message ? e.message : e));
      }
    })();
  }, [apiBase]);

  // Cargar rutinas al montar y cada vez que la pantalla reciba foco (regresar desde otra pantalla)
  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const res = await fetch(`${apiBase}/rutinas`);
          const json = await res.json().catch(() => ({}));
          if (cancelled) return;
          const items = (json && Array.isArray(json.items)) ? json.items : (Array.isArray(json) ? json : []);
          setRegistros(items);
        } catch (e) {
          // no bloquear la UI
        }
      })();
      return () => { cancelled = true; };
    }, [apiBase])
  );

  // Ticker de Cardio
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

  // Ticker de Descanso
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

  // Disparo de alarma de Cardio
  React.useEffect(() => {
    if (timerRunning && totalSelectedSeconds > 0 && timerElapsed === totalSelectedSeconds && !alarmPlayed) {
      playAlarm();
      setAlarmPlayed(true);
      Alert.alert('¡Tiempo cumplido!', 'El temporizador ha llegado al tiempo seleccionado.');
    }
  }, [timerElapsed, totalSelectedSeconds, timerRunning, alarmPlayed]);

  // Disparo de alarma de Descanso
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
        const asset = Asset.fromModule(module);
        await asset.downloadAsync();
        const source = asset.localUri ? { uri: asset.localUri } : module;
        const { sound } = await Audio.Sound.createAsync(source, { isLooping: true, volume: 0.0 });
        alarmRef.current = sound;
      }
      try {
        await alarmRef.current.playAsync();
        await alarmRef.current.setIsMutedAsync(false);
        await alarmRef.current.setVolumeAsync(0.0);
      } catch {}
    } catch (e) {
      // noop
    }
  };

  const playAlarm = async () => {
    try {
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
      const msg = (e && e.message) ? e.message : String(e);
      Alert.alert('Audio no disponible', `No se pudo reproducir assets/alarm.mp3. Verifica el archivo y reinicia el bundler. Detalle: ${msg}`);
      startVibrationLoop();
    }
  };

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

  const saveLockedTime = async (minutes, seconds) => {
    try {
      await AsyncStorage.setItem(CARDIO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds }));
    } catch (e) { /* noop */ }
  };
  const saveDescansoLockedTime = async (minutes, seconds) => {
    try {
      await AsyncStorage.setItem(DESCANSO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds }));
    } catch (e) { /* noop */ }
  };

  const handleOpenRun = async () => {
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

  const handleStartTimer = () => {
    setTimerRunning(true);
    setAlarmPlayed(false);
    setTimerElapsed(0);
    prepareAlarmSound();
  };
  const handleCloseRun = async () => {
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
        {/* Barra de menú (iconos a la derecha, logo+streak a la izquierda, título centrado) */}
        <View style={styles.menuBar}>
          <View style={styles.menuIconContainer}>
            <Image source={require('./assets/FueguitoFuertote.png')} style={styles.menuIcon} />
            <Text style={styles.streakNumber}>{streak}</Text>
          </View>
          <Text style={styles.menuTitle}>Rutinas</Text>
          <View style={styles.menuIconsRight}>
            <Pressable style={styles.iconCircleTranslucentSmall} onPress={handleOpenRun}>
              <MaterialCommunityIcons name="run-fast" size={iconSize} color="#FA6F2A" />
            </Pressable>
            <Pressable style={styles.iconCircleTranslucentSmall} onPress={handleOpenMeditation}>
              <MaterialCommunityIcons name="meditation" size={iconSize} color="#FA6F2A" />
            </Pressable>
            <Pressable style={styles.iconCircleTranslucent} onPress={() => setShowDumbbell(true)}>
              <FontAwesome5 name="dumbbell" size={iconSize} color="#FA6F2A" />
            </Pressable>
          </View>
        </View>
        {/* Botón Crear naranja arriba */}
        <View style={styles.crearButtonContainer}>
          <View style={styles.crearFondoBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable style={styles.crearButton} onPress={() => navigation.navigate('Ejercicios')}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <MaterialCommunityIcons name="arm-flex" size={32} color="#FFD700" style={{ marginRight: 10 }} />
                <Text style={styles.crearButtonText}>Crear</Text>
                <MaterialCommunityIcons name="dumbbell" size={32} color="#FFD700" style={{ marginLeft: 10 }} />
              </View>
              </Pressable>

              {/* Trash icon beside Crear */}
              <Pressable
                style={styles.trashButton}
                onPress={() => {
                  // default select first rutina's nombre if exists
                  const firstPayload = registros && registros.length > 0 ? (registros[0]?.payload ?? registros[0]?.item ?? registros[0]) : null;
                  const firstName = firstPayload ? String(firstPayload?.nombre ?? firstPayload?.name ?? '') : '';
                  setSelectedToDelete(firstName);
                  setShowDeleteModal(true);
                }}
                accessibilityLabel="Eliminar rutina"
              >
                <MaterialCommunityIcons name="trash-can" size={26} color="#fff" />
              </Pressable>
            </View>
          </View>
          
        </View>

        {/* Lista simplificada de registros: mostrar solo nombre y total_ejercicios */}
        <View style={{ width: '100%', alignItems: 'center', marginTop: 12 }}>
          <View style={styles.extraFondoBox}>
            {registros && registros.length > 0 ? (
              <View style={{ width: '100%' }}>
                {registros.map((r, i) => {
                  const payload = r?.payload ?? r?.item ?? r;
                  const key = String(r?._id ?? r?.id ?? i);
                  const nombre = String(payload?.nombre ?? payload?.name ?? '(sin nombre)');
                  const total = payload?.total_ejercicios ?? payload?.total ?? (Array.isArray(payload?.ejercicios) ? payload.ejercicios.length : 0);
                  return (
                    <Pressable
                      key={key}
                      style={[styles.routineBox, { marginTop: 8 }]}
                      onPress={() => navigation.navigate('RutinasVista', { routine: payload, optionName: nombre })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
                        <Text style={styles.routineNameTitle} numberOfLines={1} ellipsizeMode="tail">{nombre}</Text>
                        <View style={[styles.innerWhiteBox, { marginLeft: 12 }]}> 
                          <Text style={styles.innerWhiteBoxText}>{String(total)}</Text>
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.routinePlaceholder}>{routineError ? `Error: ${routineError}` : 'No hay rutinas disponibles.'}</Text>
            )}
          </View>
        </View>
      </View>
      {/* Delete modal */}
      {showDeleteModal && (
        <View style={styles.modalOverlay}>
          <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => setShowDeleteModal(false)} />
          <View style={[styles.modalBox, { width: '85%', alignItems: 'stretch' }]}>
            <Text style={styles.modalTitle}>Eliminar rutina</Text>
            <Text style={{ marginBottom: 8, textAlign: 'center' }}>Selecciona la rutina que deseas eliminar:</Text>
            <View style={{ backgroundColor: '#f6f6f6', borderRadius: 8, padding: 8 }}>
              <Picker
                selectedValue={selectedToDelete}
                onValueChange={(v) => setSelectedToDelete(String(v))}
                style={{ color: '#061E31' }}
              >
                {registros && registros.length > 0 ? registros.map((r, i) => {
                  const payload = r?.payload ?? r?.item ?? r;
                  const id = String(r?._id ?? r?.id ?? payload?._id ?? payload?.id ?? i);
                  const name = String(payload?.nombre ?? payload?.name ?? `(rutina ${i + 1})`);
                  return <Picker.Item key={id} label={name} value={name} />;
                }) : <Picker.Item label="No hay rutinas" value="" />}
              </Picker>
            </View>
            <View style={{ flexDirection: 'row', marginTop: 16 }}>
              <Pressable
                style={[styles.closeButton, { flex: 1, backgroundColor: '#E53935' }]}
                onPress={async () => {
                  try {
                    if (!selectedToDelete) return;
                    const res = await fetch(`${apiBase}/rutinas/${selectedToDelete}`, { method: 'DELETE' });
                    const json = await res.json().catch(() => ({}));
                    if (res.ok && json && json.ok) {
                      // remove from registros state by comparing 'nombre' (case-insensitive)
                      setRegistros((prev) => {
                        if (!Array.isArray(prev)) return prev;
                        return prev.filter((it) => {
                          const p = it?.payload ?? it?.item ?? it;
                          const n = String(p?.nombre ?? p?.name ?? '').trim();
                          return n.toLowerCase() !== String(selectedToDelete).trim().toLowerCase();
                        });
                      });
                      setShowDeleteModal(false);
                      return;
                    }
                    Alert.alert('Error', json && json.error ? String(json.error) : 'No se pudo eliminar la rutina');
                  } catch (e) {
                    Alert.alert('Error', String(e && e.message ? e.message : e));
                  }
                }}
              >
                <Text style={styles.closeButtonText}>Eliminar</Text>
              </Pressable>
              <Pressable style={[styles.closeButton, { flex: 1, marginLeft: 12, backgroundColor: '#CCCCCC' }]} onPress={() => setShowDeleteModal(false)}>
                <Text style={[styles.closeButtonText, { color: '#061E31' }]}>Cancelar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      {/* Modal para Menú (tres puntos) */}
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
              <Pressable style={styles.menuOption} onPress={() => { setShowNotifications(true); setShowMenu(false); }}>
                <MaterialCommunityIcons name="bell-outline" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                <Text style={styles.menuOptionText}>Notificaciones</Text>
              </Pressable>
              <Pressable style={styles.menuOption} onPress={() => { setShowConfig(true); setShowMenu(false); }}>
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
      
      {/* Descanso (igual que Cardio) */}
      {showMeditation && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={async () => { if (medPickersLocked) { await saveDescansoLockedTime(medMinutes, medSeconds); } setShowMeditation(false); setMedRunning(false); setMedElapsed(0); setMedAlarmPlayed(false); stopAlarm(); }} />
          <View style={styles.miniModalBox}>
            <Text style={styles.modalTitle}>Descanso</Text>
            {!medRunning && (
              <View
                style={{position: 'absolute', top: 20, left: -5, right: 0, zIndex: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end'}}
                pointerEvents={medPickersLocked ? 'none' : 'auto'}
              >
                <View style={{flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: 12}}>
                  <Picker
                    selectedValue={medMinutes.toString()}
                    style={{width: 100, height: 140}}
                    itemStyle={{fontSize: 22, color: '#061E31'}}
                    onValueChange={(itemValue) => setMedMinutes(Number(itemValue))}
                  >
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
                    onValueChange={(itemValue) => setMedSeconds(Number(itemValue))}
                  >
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
                <Text style={{fontSize: 36, fontWeight: 'bold', color: '#061E31'}}>{formatTime(medElapsed)}</Text>
              </View>
            ) : (
              <View style={styles.cardioSpacer} />
            )}
            <View style={{flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 12}}>
              {!medRunning && (
                <>
                  <Pressable style={[styles.closeButton, {backgroundColor: '#4CAF50', flex: 1}]} onPress={() => { setMedRunning(true); setMedAlarmPlayed(false); setMedElapsed(0); prepareAlarmSound(); }}>
                    <Text style={{color: '#fff', fontWeight: 'bold'}}>Iniciar</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.closeButton, {marginLeft: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#EEEEEE'}]}
                    onPress={async () => {
                      const next = !medPickersLocked;
                      setMedPickersLocked(next);
                      if (next) { await saveDescansoLockedTime(medMinutes, medSeconds); }
                    }}
                    accessibilityLabel={medPickersLocked ? 'Desbloquear tiempo' : 'Bloquear tiempo'}
                  >
                    <MaterialCommunityIcons name={medPickersLocked ? 'lock' : 'lock-open-variant'} size={20} color={medPickersLocked ? '#555' : '#1976D2'} />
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
      {/* Botón flotante de menú (tres puntos) en esquina inferior derecha */}
      <View style={styles.menuFloatingContainer} pointerEvents="box-none">
        <Pressable style={styles.iconCircleTranslucent} onPress={() => setShowMenu(true)}>
          <MaterialCommunityIcons name="dots-vertical" size={iconSize} color="#FA6F2A" />
        </Pressable>
      </View>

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

      {/* Modal para Run-fast icon (Cardio) */}
      {showRun && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={handleCloseRun} />
          <View style={styles.miniModalBox}>
            <Text style={styles.modalTitle}>Cardio</Text>
              {!timerRunning && (
              <View
                style={{position: 'absolute', top: 20, left: -5, right: 0, zIndex: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end'}}
                pointerEvents={pickersLocked ? 'none' : 'auto'}
              >
                <View style={{flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: 12}}>
                  <Picker
                    selectedValue={timerMinutes.toString()}
                    style={{width: 100, height: 140}}
                    itemStyle={{fontSize: 22, color: '#061E31'}}
                    onValueChange={(itemValue) => setTimerMinutes(Number(itemValue))}
                  >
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
                    onValueChange={(itemValue) => setTimerSeconds(Number(itemValue))}
                  >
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
                <Text style={{fontSize: 36, fontWeight: 'bold', color: '#061E31'}}>{formatTime(timerElapsed)}</Text>
              </View>
            ) : (
              <View style={styles.cardioSpacer} />
            )}
            <View style={{flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 12}}>
              {!timerRunning && (
                <>
                  <Pressable style={[styles.closeButton, {backgroundColor: '#4CAF50', flex: 1}]} onPress={handleStartTimer}>
                    <Text style={{color: '#fff', fontWeight: 'bold'}}>Iniciar</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.closeButton, {marginLeft: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#EEEEEE'}]}
                    onPress={async () => {
                      const next = !pickersLocked;
                      setPickersLocked(next);
                      if (next) { await saveLockedTime(timerMinutes, timerSeconds); }
                    }}
                    accessibilityLabel={pickersLocked ? 'Desbloquear tiempo' : 'Bloquear tiempo'}
                  >
                    <MaterialCommunityIcons name={pickersLocked ? 'lock' : 'lock-open-variant'} size={20} color={pickersLocked ? '#555' : '#1976D2'} />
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
      

      {/* Modal para Dumbbell icon */}
      {showDumbbell && (
        <View style={styles.modalOverlay}>
          <Pressable
            style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
            onPress={() => setShowDumbbell(false)}
          />
          <View style={styles.miniModalBox}>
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
              <View style={{alignItems: 'center', marginTop: 12}}>
                <Pressable onPress={() => setShowDumbbell(false)}>
                  <MaterialCommunityIcons name="check" size={28} color="#4CAF50" />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#061E31',
  },
  safeTop: {
    backgroundColor: '#061E31',
    paddingTop: Platform.OS === 'android' ? 0 : 0,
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
  iconCircleTranslucentSmall: {
    width: 40,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(220,220,220,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  iconCircleWhite: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    marginRight: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 6,
  },
  menuFloatingContainer: {
    position: 'absolute',
    bottom: 80,
    right: 24,
    zIndex: 50,
  },
  text: {
    color: '#fff',
    fontSize: 20,
    marginTop: 24,
    textAlign: 'center',
  },
  title: {
    fontSize:50,
    fontWeight: 'bold',
    color: '#FA6F2A',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
    alignSelf: 'center',
    marginTop: 12,
  },
  box: {
    width: 300,
    minHeight: 140,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 30,
    padding: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    marginBottom: 8,
    marginTop: 8,
  },
  image: {
    width: 110,
    height: 110,
    resizeMode: 'cover',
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
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 30,
    padding: 32,
    alignItems: 'center',
    width: 300,
    minHeight: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 10,
  },
  miniModalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    width: '80%',
    minHeight: 240,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#FA6F2A',
  },
  closeButton: {
    backgroundColor: '#FA6F2A',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginTop: 16,
  },
  closeButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  cardioSpacer: {
    width: '100%',
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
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
  crearButtonContainer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 12,
  },
  crearButton: {
    backgroundColor: '#FA6F2A',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 32,
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  crearFondoBox: {
    backgroundColor: '#123C5D',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    minWidth: 130,
    minHeight: 40,
  },
  trashButton: {
    marginLeft: 12,
    width: 46,
    height: 46,
    borderRadius: 22,
    backgroundColor: '#B00020',
    alignItems: 'center',
    justifyContent: 'center'
  },
  extraFondoBox: {
    backgroundColor: '#123C5D',
    borderRadius: 28,
    flexGrow: 1,
    width: '92%',
    alignSelf: 'center',
    marginTop: 18,
    marginBottom: 0,
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'flex-start',
    padding: 18,
  },
  routineBox: {
    backgroundColor: '#D9D9D9',
    borderRadius: 16,
    padding: 16,
    width: '100%',
  },
  routineTitle: {
    color: '#FA6F2A',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  routineNameTitle: {
    color: '#FA6F2A',
    fontSize: 30,
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    textAlign: 'left',
    flex: 1,
    marginLeft: 12,
    // sin contorno para igualar tipografía del título
  },
  routineRow: {
    color: '#061E31',
    fontSize: 14,
    marginBottom: 4,
  },
  routinePlaceholder: {
    color: '#FFFFFF',
    fontSize: 14,
    opacity: 0.9,
    textAlign: 'center',
  },
  innerBox: {
    backgroundColor: 'rgba(217,217,217,0.7)',
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
    width: '94%',
    maxWidth: 500,
    alignSelf: 'center',
    elevation: 2,
  },
  innerWhiteBox: {
    backgroundColor: '#fff',
    borderRadius: 16,
    width: 56,
    height: 44,
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  innerBoxTitle: {
    color: '#FA6F2A',
    fontSize: 24,
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    textAlign: 'left',
    width: '100%',
    paddingLeft: 8,
    textShadowColor: '#061E31',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 2,
  },
  innerWhiteBoxText: {
    color: '#FA6F2A', 
    fontSize: 30,
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    textAlign: 'center',
    textShadowColor: '#000000',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 2,
  },
  crearButtonText: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
    letterSpacing: 2,
    // sin contorno/sombra
  },
  recordJson: {
    color: '#E0F0FF',
    fontSize: 12,
    marginTop: 8,
    width: '100%'
  },
});
