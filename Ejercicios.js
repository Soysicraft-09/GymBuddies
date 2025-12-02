import React from 'react';
import { View, Text, SafeAreaView, StyleSheet, Platform, Pressable, Image, TextInput, Alert, Vibration, ScrollView, NativeModules } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio, Video } from 'expo-av';
import { Asset } from 'expo-asset';
import { Picker } from '@react-native-picker/picker';
import { Keyboard } from 'react-native';

export default function Ejercicios({ navigation }) {
  const iconSize = Platform.OS === 'android' ? 18 : 22;
  // Grupo muscular seleccionado
  const [grupo, setGrupo] = React.useState('Pecho');
  const [openGrupo, setOpenGrupo] = React.useState(false);
  // Video desde backend
  const DEFAULT_OVERRIDE = 'https://patent-hanging-consultancy-cult.trycloudflare.com';
  const API_BASE = React.useMemo(() => {
  if (DEFAULT_OVERRIDE) return DEFAULT_OVERRIDE.trim();
    const fallback = Platform.select({ ios: 'http://localhost:3000', android: 'http://10.0.2.2:3000', default: 'http://localhost:3000' });
    try {
      const scriptURL = NativeModules?.SourceCode?.scriptURL;
      if (scriptURL) {
        const m = scriptURL.match(/^https?:\/\/([^:]+):\d+/);
        const host = m && m[1];
        if (host && host !== 'localhost' && host !== '127.0.0.1') {
          return `http://${host}:3000`;
        }
      }
    } catch {}
    return fallback;
  }, []);
  const [videos, setVideos] = React.useState([]);
  const [videoError, setVideoError] = React.useState('');
  // Refs y estado: fin de reproducción por video (para reiniciar al tocar)
  const videoRefs = React.useRef({}); // { [id]: VideoRef }
  const [endedById, setEndedById] = React.useState({}); // { [id]: boolean }
  // Estado por video para dropdown de equipo
  const [equipById, setEquipById] = React.useState({}); // { [id]: 'Barra'|'Mancuerna'|'Cuerpo'|'Maquina' }
  const [equipOpen, setEquipOpen] = React.useState({}); // { [id]: boolean }
  // Overrides: si al cambiar material encontramos un registro compatible, lo guardamos aquí por key
  const [overrideByKey, setOverrideByKey] = React.useState({}); // { [vidKey]: videoObject }
  const [noCompatibleByKey, setNoCompatibleByKey] = React.useState({}); // { [vidKey]: boolean }
  // Selección por video (círculo blanco seleccionable)
  const [selectedById, setSelectedById] = React.useState({}); // { [id]: boolean }
  const selectedCount = React.useMemo(() => {
    try {
      return Object.values(selectedById).filter(Boolean).length;
    } catch {
      return 0;
    }
  });

  // Cola local de ejercicios añadidos (por key) y selección de preview en modal
  const [queuedEjercicios, setQueuedEjercicios] = React.useState([]);
  const [selectedQueuedKey, setSelectedQueuedKey] = React.useState(null);

  const handleToggleSelect = (vidKey) => {
    setSelectedById((prev) => {
      const next = { ...prev };
      const keyStr = String(vidKey);
      const vidObj = videosByKey.get(keyStr);
      const title = vidObj?.nombre || vidObj?.name || keyStr;
      if (next[keyStr]) {
        delete next[keyStr];
        setQueuedEjercicios((q) => q.filter((x) => String(x?.key) !== keyStr));
      } else {
        next[keyStr] = true;
        setQueuedEjercicios((q) => {
          // avoid duplicates by key
          if ((q || []).some((x) => String(x?.key) === keyStr)) return q || [];
          return [...(q || []), { key: keyStr, name: title }];
        });
      }
      return next;
    });
  };

  // Normaliza material de BD a etiquetas esperadas
  const normalizeMaterial = (m) => {
    if (!m || typeof m !== 'string') return 'Barra';
    const strip = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const s = strip(m.trim().toLowerCase());
    if (s.includes('mancuer') || s.includes('dumbbell')) return 'Mancuerna';
    if (s.includes('maquina') || s.includes('machine')) return 'Maquina';
    if (s.includes('cuerpo') || s.includes('peso corporal') || s.includes('bodyweight')) return 'Cuerpo';
    if (s.includes('barra') || s.includes('barbell')) return 'Barra';
    return 'Barra';
  };

  // Normaliza nombre para comparación (sin acentos, minúsculas, trim)
    const normalizeName = (s) => {
      if (!s) return '';
      try {
        const strip = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return strip(String(s)).trim().toLowerCase();
      } catch { return String(s).trim().toLowerCase(); }
    };

  // Normaliza categorías para comparar (sin acentos, minúsculas y singular/plural comunes)
  const normalizeCategoria = (c) => {
    if (!c) return '';
    const strip = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const s = strip(String(c).trim().toLowerCase());
    if (s.includes('tricep')) return 'triceps';
    if (s.includes('bicep')) return 'biceps';
    if (s.includes('hombro')) return 'hombros';
    return s;
  };

  // Cuando llegan videos, inicializar selección por video desde v.material (sin sobrescribir lo ya elegido)
  React.useEffect(() => {
    if (!Array.isArray(videos)) return;
    setEquipById((prev) => {
      const next = { ...prev };
      videos.forEach((v, idx) => {
        const key = String(v.id ?? idx);
        if (next[key] === undefined) {
          next[key] = normalizeMaterial(v?.material);
        }
      });
      return next;
    });
  }, [videos]);
  // Mapa rápido de videos por key
  const videosByKey = React.useMemo(() => {
    try {
      const m = new Map();
      (Array.isArray(videos) ? videos : []).forEach((v, idx) => {
        const key = String(v?.identificador ?? v?.id ?? v?._id ?? idx);
        m.set(key, v);
      });
      return m;
    } catch {
      return new Map();
    }
  }, [videos]);

  // Busca un video compatible por nombre normalizado y material selecionado para la key indicada
  const findCompatibleVideo = (vidKey) => {
    try {
      const orig = videosByKey.get(String(vidKey));
      if (!orig) return null;
      const targetName = normalizeName(orig?.nombre || orig?.name || '');
      const wantedMaterial = equipById[vidKey] ?? normalizeMaterial(orig?.material);
      const match = (Array.isArray(videos) ? videos : []).find((vv) => {
        const n = normalizeName(vv?.nombre || vv?.name || '');
        if (!n || n !== targetName) return false;
        const m = normalizeMaterial(vv?.material);
        return m === wantedMaterial;
      });
      return match || null;
    } catch {
      return null;
    }
  };
  React.useEffect(() => {
    (async () => {
      try {
        // Pedir solo la categoría seleccionada (case-insensitive en backend)
        const param = encodeURIComponent(grupo);
        const resMany = await fetch(`${API_BASE}/vids?categoria=${param}`);
        const jsonMany = await resMany.json().catch(() => ({}));
        if (resMany.ok && Array.isArray(jsonMany?.items)) {
          const wanted = normalizeCategoria(grupo);
          const filtered = jsonMany.items.filter((v) => normalizeCategoria(v?.categoria) === wanted);
          setVideos(filtered);
        } else {
          setVideos([]);
        }
      } catch (e) {
        setVideoError(String(e?.message || e));
      }
    })();
  }, [API_BASE, grupo]);
  // Mostrar solo el primer registro por nombre (deduplicar por nombre normalizado)
  const displayedVideos = React.useMemo(() => {
    try {
      const out = [];
      const seen = new Set();
      (Array.isArray(videos) ? videos : []).forEach((v, idx) => {
        const name = String(v?.nombre || v?.name || '');
        const n = normalizeName(name || String(idx));
        if (seen.has(n)) return;
        seen.add(n);
        out.push({ v, idx });
      });
      return out;
    } catch {
      return videos.map((v, idx) => ({ v, idx }));
    }
  }, [videos]);
  const [showMenu, setShowMenu] = React.useState(false);
  const [showNotifications, setShowNotifications] = React.useState(false);
  const [showConfig, setShowConfig] = React.useState(false);
  const [showRun, setShowRun] = React.useState(false);
  const [showMeditation, setShowMeditation] = React.useState(false);
  const [showDumbbell, setShowDumbbell] = React.useState(false);
  const [kg, setKg] = React.useState('');
  const [lbs, setLbs] = React.useState('');
  const streak = 10;
  // Modal de guardado (Nueva Rutina)
  const [showSaveModal, setShowSaveModal] = React.useState(false);
  const [routineName, setRoutineName] = React.useState('');
  const [savingRoutine, setSavingRoutine] = React.useState(false);
  const handleSave = () => { setShowSaveModal(true); };
  // Al abrir modal de guardar, imprimir en consola la cola actual
  const handleOpenSaveModal = () => {
    try {
      // convertir la cola (objetos {key,name}) en nombres únicos
      const seen = new Set();
      const names = [];
      (queuedEjercicios || []).forEach((q) => {
        const title = q?.name || String(q?.key || q);
        const n = normalizeName(title);
        if (!seen.has(n)) {
          seen.add(n);
          names.push(title);
        }
      });
      console.log('Ejercicios en cola (nombres):', names);
      console.log('Número de ejercicios en cola:', (queuedEjercicios || []).length);
    } catch (e) {
      console.log('Ejercicios en cola (queuedEjercicios):', queuedEjercicios);
    }
    setShowSaveModal(true);
  };
  const handleAcceptSave = async () => {
    try {
      const name = (routineName || '').trim();
      // Usar la cola local (queuedEjercicios) para los ids y el total, de modo que
      // las selecciones persistan aunque cambiemos de categoría en la UI.
      const ejercicioIds = (queuedEjercicios || []).map((q) => (q?.key ?? String(q)));
      const total = (queuedEjercicios || []).length;

      if (!name) {
        Alert.alert('Falta nombre', 'Ingresa un nombre para la nueva rutina.');
        return;
      }
      if (total === 0) {
        Alert.alert('Sin ejercicios', 'Selecciona al menos un ejercicio antes de guardar.');
        return;
      }

      setSavingRoutine(true);
      const payload = { nombre: name, total_ejercicios: total, ejercicios: ejercicioIds };

      // 1) Intentar guardar en /rutinas
      let ok = false;
      let serverMsg = '';
      let status = 0;
      try {
        const res = await fetch(`${API_BASE}/rutinas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        status = res.status;
        ok = res.ok;
        try {
          const json = await res.json();
          ok = ok && (json?.ok !== false);
          serverMsg = json?.message || json?.error || '';
        } catch {
          try { serverMsg = await res.text(); } catch {}
        }
      } catch (e) {
        serverMsg = String(e?.message || e);
      }

      // 2) Fallback a /registros si /rutinas falla o no existe
      if (!ok) {
        try {
          const backup = {
            collection: 'rutinas',
            action: 'create',
            fuente: 'app-mobile',
            payload,
          };
          const res2 = await fetch(`${API_BASE}/registros`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(backup),
          });
          if (res2.ok) {
            ok = true;
            serverMsg = serverMsg || `Guardado en respaldo (/registros).`;
          } else {
            try {
              const txt = await res2.text();
              serverMsg = serverMsg || txt || 'Fallo en respaldo /registros';
            } catch {}
          }
        } catch (e2) {
          if (!serverMsg) serverMsg = String(e2?.message || e2);
        }
      }

      if (ok) {
        setShowSaveModal(false);
        setRoutineName('');
        // Opcional: limpiar selección
        setSelectedById({});
        setQueuedEjercicios([]);
        Alert.alert('Rutina guardada', 'Se guardó la nueva rutina correctamente.');
      } else {
        const detail = serverMsg ? ` Detalle: ${serverMsg}${status ? ` (HTTP ${status})` : ''}` : '';
        Alert.alert('Error al guardar', `No se pudo guardar la rutina.${detail}`);
      }
    } catch (e) {
      Alert.alert('Error', String(e?.message || e));
    } finally {
      setSavingRoutine(false);
    }
  };
  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem('usuario');
      await AsyncStorage.removeItem('contraseña');
    } catch (e) {
      // noop
    }
    if (typeof navigation !== 'undefined') {
      navigation.reset({ index: 0, routes: [{ name: 'PantallaNueva' }] });
    }
  };

  // Conversor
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

  // Cardio/Descanso state and helpers (paridad con Rutinas)
  const [timerMinutes, setTimerMinutes] = React.useState(0);
  const [timerSeconds, setTimerSeconds] = React.useState(0);
  const [timerRunning, setTimerRunning] = React.useState(false);
  const [timerElapsed, setTimerElapsed] = React.useState(0);
  const [alarmPlayed, setAlarmPlayed] = React.useState(false);
  const [pickersLocked, setPickersLocked] = React.useState(true);
  const alarmRef = React.useRef(null);
  const vibrationIntervalRef = React.useRef(null);
  const CARDIO_LAST_LOCKED_TIME_KEY = 'cardio:lastLockedTime';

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

  React.useEffect(() => {
    (async () => {
      try { await Asset.loadAsync([require('./assets/alarm.mp3')]); } catch {}
    })();
  }, []);

  React.useEffect(() => {
    let interval = null;
    if (showRun && timerRunning) {
      interval = setInterval(() => setTimerElapsed((p) => p + 1), 1000);
    } else if (!timerRunning) {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [timerRunning, showRun]);

  React.useEffect(() => {
    let interval = null;
    if (showMeditation && medRunning) {
      interval = setInterval(() => setMedElapsed((p) => p + 1), 1000);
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
    } catch {}
  };
  const playAlarm = async () => {
    try {
      if (Platform.OS === 'ios') {
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true, staysActiveInBackground: false });
      } else {
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true, staysActiveInBackground: false, shouldDuckAndroid: true, playThroughEarpieceAndroid: false });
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
      try { await alarmRef.current.playAsync(); } catch (playErr) {
        Alert.alert('Error al reproducir', `Se cargó el audio pero no se pudo iniciar la reproducción. Detalle: ${String(playErr && playErr.message || playErr)}`);
      }
      startVibrationLoop();
    } catch (e) {
      const msg = (e && e.message) ? e.message : String(e);
      Alert.alert('Audio no disponible', `No se pudo reproducir assets/alarm.mp3. Detalle: ${msg}`);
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
    } catch {}
  };

  const saveLockedTime = async (minutes, seconds) => {
    try { await AsyncStorage.setItem(CARDIO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds })); } catch {}
  };
  const saveDescansoLockedTime = async (minutes, seconds) => {
    try { await AsyncStorage.setItem(DESCANSO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds })); } catch {}
  };
  const handleOpenRun = async () => {
    try {
      const saved = await AsyncStorage.getItem(CARDIO_LAST_LOCKED_TIME_KEY);
      if (saved) {
        const { minutes, seconds } = JSON.parse(saved);
        if (Number.isInteger(minutes) && Number.isInteger(seconds)) {
          setTimerMinutes(minutes); setTimerSeconds(seconds);
        } else { setTimerMinutes(0); setTimerSeconds(0); }
      } else { setTimerMinutes(0); setTimerSeconds(0); }
    } catch { setTimerMinutes(0); setTimerSeconds(0); }
    setTimerRunning(false); setTimerElapsed(0); setAlarmPlayed(false); setPickersLocked(true); setShowRun(true);
  };
  const handleOpenMeditation = async () => {
    try {
      const saved = await AsyncStorage.getItem(DESCANSO_LAST_LOCKED_TIME_KEY);
      if (saved) {
        const { minutes, seconds } = JSON.parse(saved);
        if (Number.isInteger(minutes) && Number.isInteger(seconds)) { setMedMinutes(minutes); setMedSeconds(seconds); }
        else { setMedMinutes(0); setMedSeconds(0); }
      } else { setMedMinutes(0); setMedSeconds(0); }
    } catch { setMedMinutes(0); setMedSeconds(0); }
    setMedRunning(false); setMedElapsed(0); setMedAlarmPlayed(false); setMedPickersLocked(true); setShowMeditation(true);
  };
  const handleStartTimer = () => { setTimerRunning(true); setAlarmPlayed(false); setTimerElapsed(0); prepareAlarmSound(); };
  const handleCloseRun = async () => {
    if (pickersLocked) { await saveLockedTime(timerMinutes, timerSeconds); }
    setShowRun(false); setTimerRunning(false); setTimerElapsed(0); setAlarmPlayed(false); stopAlarm();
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
          <Text style={styles.menuTitle}>Ejercicios</Text>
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
        {/* Botón Guardar - abajo a la izquierda, a la altura de los botones de menú */}
        <View style={styles.saveFloatingContainer}>
          <View style={styles.queueRow}>
            <Text style={styles.queueLabel}>Ejercicios en cola:</Text>
            <Text style={styles.queueCount}>{selectedCount}</Text>
          </View>
          <Pressable onPress={handleOpenSaveModal} style={styles.saveButton}>
            <Text style={styles.saveButtonText}>Guardar</Text>
          </Pressable>
        </View>

  <ScrollView contentContainerStyle={styles.body}>
          {/* Barra desplegable de grupos musculares (click para abrir lista) */}
          <Pressable style={styles.groupBar} onPress={() => setOpenGrupo(true)}>
            <MaterialCommunityIcons name="dumbbell" size={20} color="#FA6F2A" style={{ marginRight: 8 }} />
            <Text style={styles.groupSelectedText}>{grupo}</Text>
            <MaterialCommunityIcons name="chevron-down" size={22} color="#FA6F2A" style={{ marginLeft: 'auto' }} />
          </Pressable>

          {/* Lista de depuración removida a solicitud */}

          {/* Card "Catálogo de ejercicios" removida a solicitud */}

          {/* Videos desde Cloudinary (vía backend) */}
          <View style={styles.videoCard}>
            {videos.length > 0 ? (
              displayedVideos.map(({ v, idx }) => {
                const vidKey = String(v?.identificador ?? v?.id ?? v?._id ?? idx);
                const currentEquip = equipById[vidKey] ?? normalizeMaterial(v?.material);
                const source = overrideByKey[vidKey] ?? v;
                const isSelected = !!selectedById[vidKey];
                const isMenuOpen = !!equipOpen[vidKey];
                return (
                  <Pressable
                    key={vidKey}
                    style={[styles.videoItemCard, isSelected && styles.videoItemCardSelected, isMenuOpen && styles.videoItemCardRaised]}
                    onPress={() => { if (!noCompatibleByKey[vidKey]) handleToggleSelect(vidKey); }}
                  >
                    {/* Círculo blanco seleccionable */}
                    <Pressable
                      style={[styles.selectCircle, isSelected && styles.selectCircleSelected]}
                      onPress={() => { if (!noCompatibleByKey[vidKey]) handleToggleSelect(vidKey); }}
                      hitSlop={8}
                      disabled={!!noCompatibleByKey[vidKey]}
                    >
                      {isSelected ? <View style={styles.selectCircleDot} /> : null}
                    </Pressable>
                    <Text style={styles.videoName}>{source?.nombre || source?.name || 'Video'}</Text>
                    {noCompatibleByKey[vidKey] ? (
                      <View style={styles.videoBox}>
                        <View style={styles.overlayBox} pointerEvents="none">
                          <Text style={styles.overlayText}>Contenido inexistente</Text>
                        </View>
                      </View>
                    ) : (
                      <Pressable
                        style={styles.videoBox}
                        onPress={async () => {
                          try {
                            const ref = videoRefs.current[vidKey];
                            if (!ref) return;
                            const status = await ref.getStatusAsync();
                            if (!status?.isLoaded) {
                              await ref.loadAsync({ uri: source.url }, { shouldPlay: true, isLooping: false }, true);
                              setEndedById((p) => ({ ...p, [vidKey]: false }));
                              return;
                            }
                            const dur = status.durationMillis || 0;
                            const pos = status.positionMillis || 0;
                            const atEnd = status.didJustFinish === true || (dur > 0 && pos >= dur - 300);
                            if (atEnd) {
                              await ref.setPositionAsync(0);
                              await ref.playAsync();
                              setEndedById((p) => ({ ...p, [vidKey]: false }));
                              return;
                            }
                            if (!status.isPlaying) {
                              await ref.playAsync();
                              setEndedById((p) => ({ ...p, [vidKey]: false }));
                            } else {
                              await ref.pauseAsync();
                            }
                          } catch (err) {
                            setVideoError(String(err?.message || err));
                          }
                        }}
                      >
                        <Video
                          source={{ uri: source.url }}
                          style={styles.video}
                          ref={(r) => {
                            if (r) videoRefs.current[vidKey] = r; else delete videoRefs.current[vidKey];
                          }}
                          useNativeControls={false}
                          resizeMode="contain"
                          shouldPlay={false}
                          isLooping={false}
                          onPlaybackStatusUpdate={(s) => {
                            if (s?.isLoaded && s.didJustFinish) {
                              setEndedById((p) => ({ ...p, [vidKey]: true }));
                            }
                          }}
                          onError={(e) => setVideoError(String(e?.message || e))}
                        />
                      </Pressable>
                    )}
                    {/* Y removido de esta posición; se mostrará debajo de Errores comunes */}
                    
                    {/* Texto de material removido a solicitud; solo se muestra el dropdown */}
                    {/* Dropdown de equipo por video */}
                    <View style={styles.equipContainer}>
                      <Pressable
                        style={styles.equipBar}
                        onPress={() => setEquipOpen((p) => ({ ...p, [vidKey]: !p[vidKey] }))}
                      >
                        <MaterialCommunityIcons name="dumbbell" size={18} color="#FA6F2A" style={{ marginRight: 8 }} />
                        <Text style={styles.equipSelectedText}>{currentEquip}</Text>
                        <MaterialCommunityIcons name="chevron-down" size={20} color="#FA6F2A" style={{ marginLeft: 'auto' }} />
                      </Pressable>
                      {equipOpen[vidKey] && (
                        <View style={styles.equipOptions}>
                          {['Barra','Mancuerna','Cuerpo','Maquina'].map((opt) => (
                            <Pressable
                              key={opt}
                              style={styles.equipOptionRow}
                              onPress={() => {
                                // Actualizar selección local del dropdown
                                setEquipById((p) => ({ ...p, [vidKey]: opt }));
                                setEquipOpen((p) => ({ ...p, [vidKey]: false }));
                                try {
                                  // Buscar en todos los videos uno con mismo nombre normalizado y material igual a la opción seleccionada
                                  const targetName = normalizeName(v?.nombre || v?.name || '');
                                  const match = (Array.isArray(videos) ? videos : []).find((vv) => {
                                    const n = normalizeName(vv?.nombre || vv?.name || '');
                                    if (!n || n !== targetName) return false;
                                    return normalizeMaterial(vv?.material) === opt;
                                  });
                                  if (match) {
                                    // Sobrescribir la fuente mostrada para esta tarjeta
                                    setOverrideByKey((p) => ({ ...p, [vidKey]: match }));
                                    setNoCompatibleByKey((p) => {
                                      const copy = { ...p }; delete copy[vidKey]; return copy;
                                    });
                                  } else {
                                    // No hay compatibilidad: limpiar override y marcar no-compatible
                                    setOverrideByKey((p) => { const copy = { ...p }; delete copy[vidKey]; return copy; });
                                    setNoCompatibleByKey((p) => ({ ...p, [vidKey]: true }));
                                  }
                                } catch (e) {
                                  // En caso de error, no bloquear la UI
                                  setOverrideByKey((p) => { const copy = { ...p }; delete copy[vidKey]; return copy; });
                                  setNoCompatibleByKey((p) => ({ ...p, [vidKey]: true }));
                                }
                              }}
                            >
                              <Text style={styles.equipOptionText}>{opt}</Text>
                              {currentEquip === opt && (
                                <MaterialCommunityIcons name="check" size={18} color="#4CAF50" />
                              )}
                            </Pressable>
                          ))}
                        </View>
                      )}
                    </View>
                    {/* Descripción debajo de la barra desplegable */}
                    {noCompatibleByKey[vidKey] ? (
                      <Text style={styles.descriptionText}>Contenido inexistente</Text>
                    ) : (typeof source?.descripcion === 'string' && source.descripcion.trim() ? (
                      <Text style={styles.descriptionText}>{source.descripcion.trim()}</Text>
                    ) : null)}
                    {/* Errores comunes debajo de la descripción */}
                    <Text style={styles.errorsTitleText}>Errores comunes:</Text>
                    {(() => {
                      // Errores comunes: si no hay compatibilidad, mostrar solo una vez el mensaje
                      if (noCompatibleByKey[vidKey]) {
                        return (
                          <View style={styles.errorsList}>
                            <Text style={styles.errorsText}>Contenido inexistente</Text>
                          </View>
                        );
                      }
                      const val = source?.errores;
                      let lines = [];
                      const splitLines = (s) => String(s).split(/\r?\n/).map((x) => x.trim()).filter((x) => x.length > 0);
                      if (Array.isArray(val)) {
                        lines = val.flatMap((x) => splitLines(x));
                      } else if (val && typeof val === 'object') {
                        try {
                          lines = Object.values(val).flatMap((x) => splitLines(x));
                        } catch {
                          lines = [];
                        }
                      } else if (val !== undefined && val !== null) {
                        lines = splitLines(val);
                      }
                      // Fallback: si existe val pero no se pudo extraer líneas, mostrar el JSON serializado
                      if (lines.length === 0 && val !== undefined && val !== null) {
                        try { lines = [JSON.stringify(val)]; } catch { lines = [String(val)]; }
                      }
                      return (
                        <View style={styles.errorsList}>
                          {lines.map((ln, i) => (
                            <Text key={i} style={styles.errorsText}>• {ln}</Text>
                          ))}
                        </View>
                      );
                    })()}
                    {/* id del video debajo de errores comunes */}
                    
                    {/* Comparacion desde la tabla de videos (primero) */}
                    {(() => {
                      // Comparación: si no hay compatibilidad, no repetir el mensaje
                      if (noCompatibleByKey[vidKey]) return null;
                      const val = source?.comparacion ?? source?.['comparación'];
                      let lines = [];
                      const splitLines = (s) => String(s).split(/\r?\n/).map((x) => x.trim()).filter((x) => x.length > 0);
                      if (Array.isArray(val)) {
                        lines = val.flatMap((x) => splitLines(x));
                      } else if (val && typeof val === 'object') {
                        try { lines = Object.values(val).flatMap((x) => splitLines(x)); } catch { lines = []; }
                      } else if (val !== undefined && val !== null) {
                        lines = splitLines(val);
                      }
                      if (lines.length === 0 && val !== undefined && val !== null) {
                        try { lines = [JSON.stringify(val)]; } catch { lines = [String(val)]; }
                      }
                      if (lines.length === 0) return null;
                      return (
                        <View style={styles.errorsList}>
                          {lines.map((ln, i) => (
                            <Text key={`comparacion-${i}`} style={styles.errorsText}>• {ln}</Text>
                          ))}
                        </View>
                      );
                    })()}
                    {/* Riesgos desde la tabla de videos */}
                    {(() => {
                      // Riesgos: no repetir mensaje cuando no hay compatibilidad
                      if (noCompatibleByKey[vidKey]) return null;
                      const val = source?.riesgos;
                      let lines = [];
                      const splitLines = (s) => String(s).split(/\r?\n/).map((x) => x.trim()).filter((x) => x.length > 0);
                      if (Array.isArray(val)) {
                        lines = val.flatMap((x) => splitLines(x));
                      } else if (val && typeof val === 'object') {
                        try { lines = Object.values(val).flatMap((x) => splitLines(x)); } catch { lines = []; }
                      } else if (val !== undefined && val !== null) {
                        lines = splitLines(val);
                      }
                      if (lines.length === 0 && val !== undefined && val !== null) {
                        try { lines = [JSON.stringify(val)]; } catch { lines = [String(val)]; }
                      }
                      if (lines.length === 0) return null;
                      return (
                        <View style={styles.errorsList}>
                          {lines.map((ln, i) => (
                            <Text key={`riesgos-${i}`} style={styles.errorsText}>• {ln}</Text>
                          ))}
                        </View>
                      );
                    })()}
                    {/* Campo 'x' desde la tabla de videos */}
                    {(() => {
                      // Campo 'x': no repetir mensaje cuando no hay compatibilidad
                      if (noCompatibleByKey[vidKey]) return null;
                      const val = source?.x ?? source?.X;
                      let lines = [];
                      const splitLines = (s) => String(s).split(/\r?\n/).map((x) => x.trim()).filter((x) => x.length > 0);
                      if (Array.isArray(val)) {
                        lines = val.flatMap((x) => splitLines(x));
                      } else if (val && typeof val === 'object') {
                        try { lines = Object.values(val).flatMap((x) => splitLines(x)); } catch { lines = []; }
                      } else if (val !== undefined && val !== null) {
                        lines = splitLines(val);
                      }
                      if (lines.length === 0 && val !== undefined && val !== null) {
                        try { lines = [JSON.stringify(val)]; } catch { lines = [String(val)]; }
                      }
                      if (lines.length === 0) return null;
                      return (
                        <View style={styles.errorsList}>
                          {lines.map((ln, i) => (
                            <Text key={`x-${i}`} style={styles.errorsText}>• {ln}</Text>
                          ))}
                        </View>
                      );
                    })()}
                    {/* Campo 'y' desde la tabla de videos (debajo de errores comunes) */}
                    {(() => {
                      // Campo 'y': no repetir mensaje cuando no hay compatibilidad
                      if (noCompatibleByKey[vidKey]) return null;
                      const val = source?.y ?? source?.Y;
                      let lines = [];
                      const splitLines = (s) => String(s).split(/\r?\n/).map((x) => x.trim()).filter((x) => x.length > 0);
                      if (Array.isArray(val)) {
                        lines = val.flatMap((x) => splitLines(x));
                      } else if (val && typeof val === 'object') {
                        try { lines = Object.values(val).flatMap((x) => splitLines(x)); } catch { lines = []; }
                      } else if (val !== undefined && val !== null) {
                        lines = splitLines(val);
                      }
                      if (lines.length === 0 && val !== undefined && val !== null) {
                        try { lines = [JSON.stringify(val)]; } catch { lines = [String(val)]; }
                      }
                      if (lines.length === 0) return null;
                      return (
                        <View style={styles.errorsList}>
                          {lines.map((ln, i) => (
                            <Text key={`y-${i}`} style={styles.errorsText}>• {ln}</Text>
                          ))}
                        </View>
                      );
                    })()}
                    {/* Si no hay compatibilidad, el recuadro se muestra en la zona del video (arriba). No repetir aquí. */}
                  </Pressable>
                );
              })
            ) : (
              <Text style={styles.subtitle}>{videoError ? `Error cargando videos: ${videoError}` : `No hay videos de ${grupo}.`}</Text>
            )}
          </View>
        </ScrollView>
      </View>

      {/* Modal Menú */}
      {showMenu && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setShowMenu(false)} />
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

      {/* Notificaciones */}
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

      {/* Configuración */}
      {showConfig && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setShowConfig(false)} />
          <View style={[styles.modalBox, { minHeight: 240 }] }>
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

      {/* Selección de grupo muscular */}
      {openGrupo && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setOpenGrupo(false)} />
          <View style={[styles.modalBox, { paddingVertical: 12, width: '80%' }]}>
            <Text style={styles.modalTitle}>Grupo muscular</Text>
            <View style={{ width: '100%', marginTop: 6 }}>
              {['Pecho','Espalda','Triceps','Biceps','Pierna','Hombros'].map((g) => (
                <Pressable key={g} style={styles.groupOptionRow} onPress={() => { setGrupo(g); setOpenGrupo(false); }}>
                  <Text style={styles.groupOptionText}>{g}</Text>
                  {grupo === g && <MaterialCommunityIcons name="check" size={20} color="#4CAF50" />}
                </Pressable>
              ))}
            </View>
            <Pressable style={[styles.closeButton, { marginTop: 10 }]} onPress={() => setOpenGrupo(false)}>
              <Text style={styles.closeButtonText}>Cerrar</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Cardio */}
      {showRun && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={handleCloseRun} />
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Cardio</Text>
            {!timerRunning && (
              <View style={{position:'absolute',top:20,left:-5,right:0,zIndex:10,flexDirection:'row',justifyContent:'center',alignItems:'flex-end'}} pointerEvents={pickersLocked ? 'none' : 'auto'}>
                <View style={{flexDirection:'row',alignItems:'flex-end',marginHorizontal:12}}>
                  <Picker selectedValue={timerMinutes.toString()} style={{width:100,height:140}} itemStyle={{fontSize:22,color:'#061E31'}} onValueChange={(v)=>setTimerMinutes(Number(v))}>
                    {[...Array(60).keys()].map((m)=>(<Picker.Item key={m} label={m.toString().padStart(2,'0')} value={m.toString()} />))}
                  </Picker>
                  <Text style={{fontSize:16,color:'#061E31',marginLeft:8,marginBottom:8}}>min</Text>
                </View>
                <View style={{flexDirection:'row',alignItems:'flex-end',marginHorizontal:12}}>
                  <Picker selectedValue={timerSeconds.toString()} style={{width:100,height:140}} itemStyle={{fontSize:22,color:'#061E31'}} onValueChange={(v)=>setTimerSeconds(Number(v))}>
                    {[...Array(60).keys()].map((s)=>(<Picker.Item key={s} label={s.toString().padStart(2,'0')} value={s.toString()} />))}
                  </Picker>
                  <Text style={{fontSize:16,color:'#061E31',marginLeft:8,marginBottom:8}}>seg</Text>
                </View>
              </View>
            )}
            {timerRunning ? (
              <View style={styles.cardioSpacer}><Text style={{fontSize:48,fontWeight:'bold',color:'#061E31'}}>{formatTime(timerElapsed)}</Text></View>
            ) : (
              <View style={styles.cardioSpacer} />
            )}
            <View style={{flexDirection:'row',justifyContent:'space-between',width:'100%',marginTop:16}}>
              {!timerRunning && (
                <>
                  <Pressable style={[styles.closeButton,{backgroundColor:'#4CAF50',flex:1}]} onPress={()=>{ setTimerRunning(true); setAlarmPlayed(false); setTimerElapsed(0); prepareAlarmSound(); }}>
                    <Text style={{color:'#fff',fontWeight:'bold'}}>Iniciar</Text>
                  </Pressable>
                  <Pressable style={[styles.closeButton,{marginLeft:12,paddingVertical:8,paddingHorizontal:12,backgroundColor:'#EEEEEE'}]} onPress={async()=>{ const next=!pickersLocked; setPickersLocked(next); if(next){ await saveLockedTime(timerMinutes,timerSeconds); } }}>
                    <MaterialCommunityIcons name={pickersLocked ? 'lock' : 'lock-open-variant'} size={22} color={pickersLocked ? '#555' : '#1976D2'} />
                  </Pressable>
                </>
              )}
              {timerRunning && (
                <Pressable style={[styles.closeButton,{backgroundColor:'#E53935',flex:1}]} onPress={()=>{ setTimerRunning(false); stopAlarm(); }}>
                  <Text style={{color:'#fff',fontWeight:'bold'}}>Parar</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      )}

      {/* Descanso */}
      {showMeditation && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={()=>{ if(medPickersLocked){ saveDescansoLockedTime(medMinutes,medSeconds);} setShowMeditation(false); setMedRunning(false); setMedElapsed(0); setMedAlarmPlayed(false); stopAlarm(); }} />
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Descanso</Text>
            {!medRunning && (
              <View style={{position:'absolute',top:20,left:-5,right:0,zIndex:10,flexDirection:'row',justifyContent:'center',alignItems:'flex-end'}} pointerEvents={medPickersLocked ? 'none' : 'auto'}>
                <View style={{flexDirection:'row',alignItems:'flex-end',marginHorizontal:12}}>
                  <Picker selectedValue={medMinutes.toString()} style={{width:100,height:140}} itemStyle={{fontSize:22,color:'#061E31'}} onValueChange={(v)=>setMedMinutes(Number(v))}>
                    {[...Array(60).keys()].map((m)=>(<Picker.Item key={m} label={m.toString().padStart(2,'0')} value={m.toString()} />))}
                  </Picker>
                  <Text style={{fontSize:16,color:'#061E31',marginLeft:8,marginBottom:8}}>min</Text>
                </View>
                <View style={{flexDirection:'row',alignItems:'flex-end',marginHorizontal:12}}>
                  <Picker selectedValue={medSeconds.toString()} style={{width:100,height:140}} itemStyle={{fontSize:22,color:'#061E31'}} onValueChange={(v)=>setMedSeconds(Number(v))}>
                    {[...Array(60).keys()].map((s)=>(
                      <Picker.Item key={s} label={s.toString().padStart(2,'0')} value={s.toString()} />
                    ))}
                  </Picker>
                  <Text style={{fontSize:16,color:'#061E31',marginLeft:8,marginBottom:8}}>seg</Text>
                </View>
              </View>
            )}
            {medRunning ? (
              <View style={styles.cardioSpacer}><Text style={{fontSize:48,fontWeight:'bold',color:'#061E31'}}>{formatTime(medElapsed)}</Text></View>
            ) : (
              <View style={styles.cardioSpacer} />
            )}
            <View style={{flexDirection:'row',justifyContent:'space-between',width:'100%',marginTop:16}}>
              {!medRunning && (
                <>
                  <Pressable style={[styles.closeButton,{backgroundColor:'#4CAF50',flex:1}]} onPress={()=>{ setMedRunning(true); setMedAlarmPlayed(false); setMedElapsed(0); prepareAlarmSound(); }}>
                    <Text style={{color:'#fff',fontWeight:'bold'}}>Iniciar</Text>
                  </Pressable>
                  <Pressable style={[styles.closeButton,{marginLeft:12,paddingVertical:8,paddingHorizontal:12,backgroundColor:'#EEEEEE'}]} onPress={async()=>{ const next=!medPickersLocked; setMedPickersLocked(next); if(next){ await saveDescansoLockedTime(medMinutes,medSeconds);} }}>
                    <MaterialCommunityIcons name={medPickersLocked ? 'lock' : 'lock-open-variant'} size={22} color={medPickersLocked ? '#555' : '#1976D2'} />
                  </Pressable>
                </>
              )}
              {medRunning && (
                <Pressable style={[styles.closeButton,{backgroundColor:'#E53935',flex:1}]} onPress={()=>{ setMedRunning(false); stopAlarm(); }}>
                  <Text style={{color:'#fff',fontWeight:'bold'}}>Parar</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      )}

      {/* Conversor */}
      {showDumbbell && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setShowDumbbell(false)} />
          <View style={[styles.modalBox, { minHeight: 240 }]}>
            <Text style={styles.modalTitle}>Conversor</Text>
            <View style={{marginVertical:16,alignItems:'center'}}>
              <Text style={{fontSize:18,marginBottom:8}}>Kilogramos (kg):</Text>
              <View style={{flexDirection:'row',alignItems:'center',marginBottom:8}}>
                <TextInput style={{borderWidth:1,borderColor:'#ccc',borderRadius:8,padding:8,fontSize:18,backgroundColor:'#fff',width:'50%'}} keyboardType="numeric" value={kg} onChangeText={handleKgChange} placeholder="0" />
                <Text style={{marginLeft:12,fontSize:18,minWidth:40,textAlign:'right'}}>kg</Text>
              </View>
              <Text style={{fontSize:18,marginVertical:8}}>Libras (lbs):</Text>
              <View style={{flexDirection:'row',alignItems:'center',marginBottom:8}}>
                <TextInput style={{borderWidth:1,borderColor:'#ccc',borderRadius:8,padding:8,fontSize:18,backgroundColor:'#fff',width:'50%'}} keyboardType="numeric" value={lbs} onChangeText={handleLbsChange} placeholder="0" />
                <Text style={{marginLeft:12,fontSize:18,minWidth:40,textAlign:'right'}}>lbs</Text>
              </View>
              <View style={{alignItems:'center',marginTop:16}}>
                <Pressable onPress={Keyboard.dismiss}>
                  <MaterialCommunityIcons name="check" size={32} color="#4CAF50" />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Nueva Rutina - Modal con fondo azul */}
      {showSaveModal && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setShowSaveModal(false)} />
          <View style={styles.saveModalBox}>
            <Text style={styles.saveModalTitle}>Nueva Rutina</Text>
            <View style={{ alignSelf: 'stretch' }}>
              <Text style={styles.saveLabel}>Nombre:</Text>
              <TextInput
                style={styles.saveInput}
                value={routineName}
                onChangeText={setRoutineName}
                placeholder="Escribe el nombre"
                placeholderTextColor="#DCEBFF"
              />
            </View>
              {/* Mostrar ejercicios en cola (únicos por nombre) */}
              <View style={{ marginTop: 12, alignSelf: 'stretch' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={[styles.saveLabel]}>Ejercicios en cola:</Text>
                  <Text style={[styles.saveLabel, { marginLeft: 8, color: '#FFFFFF' }]}>{selectedCount}</Text>
                </View>
                      {(queuedEjercicios || []).length === 0 ? (
                        <Text style={styles.metaText}>No hay ejercicios en la cola.</Text>
                      ) : (
                        <View style={styles.queuedList}>
                          {(() => {
                            const seen = new Set();
                            const uniques = [];
                            for (const q of (queuedEjercicios || [])) {
                              const name = q?.name || String(q?.key || q);
                              const n = normalizeName(name);
                              if (seen.has(n)) continue;
                              seen.add(n);
                              uniques.push({ key: q?.key || String(name), name, normalized: n });
                            }
                            return uniques.map((u) => (
                              <Text key={u.key} style={styles.queuedItem}>• {u.name}</Text>
                            ));
                          })()}
                        </View>
                      )}
              </View>
              {/* Preview del ejercicio seleccionado en la lista (si hay) */}
              <View style={{ marginTop: 12, alignSelf: 'stretch' }}>
                {selectedQueuedKey ? (() => {
                  const v = videosByKey.get(String(selectedQueuedKey));
                  if (v) {
                    return (
                      <View style={{ padding: 8, backgroundColor: '#0E2F4A', borderRadius: 10 }}>
                        <Text style={{ color: '#FA6F2A', fontWeight: 'bold' }}>{v?.nombre || v?.name}</Text>
                        {v?.descripcion ? <Text style={styles.metaText}>{v.descripcion}</Text> : null}
                      </View>
                    );
                  }
                  // fallback: show queued name if we don't have the video object (category changed)
                  const queued = (queuedEjercicios || []).find((x) => String(x?.key) === String(selectedQueuedKey));
                  const title = queued?.name || String(selectedQueuedKey);
                  return (
                    <View style={{ padding: 8, backgroundColor: '#0E2F4A', borderRadius: 10 }}>
                      <Text style={{ color: '#FA6F2A', fontWeight: 'bold' }}>{title}</Text>
                    </View>
                  );
                })() : null}
              </View>
            <Pressable
              style={[styles.saveAcceptButton, { marginTop: 10, backgroundColor: savingRoutine ? '#E0E0E0' : '#FFFFFF' }]}
              disabled={savingRoutine}
              onPress={handleAcceptSave}
            >
              <Text style={[styles.saveAcceptText, { color: savingRoutine ? '#999' : '#FA6F2A' }]}>
                {savingRoutine ? 'Guardando…' : 'Guardar' }
              </Text>
            </Pressable>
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
  menuFloatingContainer: {
    position: 'absolute',
    bottom: 80,
    right: 24,
    zIndex: 50,
  },
  saveFloatingContainer: {
    position: 'absolute',
    bottom: 80,
    left: 24,
    zIndex: 50,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  queueLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  queueCount: {
    color: '#FA6F2A',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  saveButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: '#FA6F2A',
    fontSize: 20,
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    textAlign: 'center',
  },
  body: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingBottom: 96,
  },
  groupBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '92%',
    backgroundColor: '#123C5D',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(250,111,42,0.6)',
    paddingHorizontal: 12,
    marginBottom: 12,
    height: 44,
  },
  groupSelectedText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  metaContainer: { marginTop: 8 },
  groupOptionRow: {
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 10,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupOptionText: {
    fontSize: 16,
    color: '#061E31',
    fontWeight: 'bold',
  },
  card: {
    backgroundColor: '#123C5D',
    width: '92%',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
  },
  title: {
    color: '#FFD700',
    fontSize: 24,
    fontWeight: 'bold',
  },
  subtitle: {
    color: '#ffffff',
    fontSize: 16,
    marginTop: 8,
    textAlign: 'center',
  },
  videoCard: {
    backgroundColor: '#123C5D',
    width: '92%',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  videoBox: {
    width: '100%',
    aspectRatio: 16/9,
    backgroundColor: '#000',
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 8,
  },
  overlayBox: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    zIndex: 10,
  },
  overlayText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  videoItemCard: {
    width: '100%',
    backgroundColor: '#123C5D',
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(250,111,42,0.45)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  videoItemCardSelected: {
    borderColor: '#FFFFFF',
    borderWidth: 2,
  },
  videoItemCardRaised: {
    position: 'relative',
    zIndex: 1000,
    elevation: 12,
  },
  selectCircle: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectCircleSelected: {
    backgroundColor: '#FFFFFF',
  },
  selectCircleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FA6F2A',
  },
  videoName: {
    color: '#FA6F2A',
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    textAlign: 'center',
    marginBottom: 6,
  },
  equipContainer: {
    width: '100%',
    marginTop: 10,
    alignItems: 'flex-end',
    position: 'relative',
    zIndex: 10,
  },
  equipBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 160,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    paddingHorizontal: 10,
    height: 36,
  },
  equipSelectedText: {
    color: '#061E31',
    fontSize: 14,
    fontWeight: '700',
  },
  equipOptions: {
    width: 160,
    position: 'absolute',
    top: 44,
    right: 0,
    zIndex: 100,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  equipOptionRow: {
    width: '100%',
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  equipOptionText: {
    fontSize: 14,
    color: '#061E31',
    fontWeight: '700',
  },
  materialText: {
    marginTop: 8,
    color: '#E0F0FF',
    fontSize: 13,
    textAlign: 'right',
  },
  descriptionText: {
    marginTop: 8,
    color: '#E0F0FF',
    fontSize: 13,
    textAlign: 'center',
  },
  errorsTitleText: {
    marginTop: 10,
    color: '#E53935',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  errorsText: {
    marginTop: 4,
    color: '#E0F0FF',
    fontSize: 13,
    textAlign: 'center',
  },
  errorsList: {
    marginTop: 4,
    alignSelf: 'stretch',
    paddingHorizontal: 6,
  },
  queuedList: {
    maxHeight: 160,
    paddingHorizontal: 8,
  },
  queuedItem: {
    color: '#E0F0FF',
    fontSize: 14,
    marginTop: 4,
  },
  metaText: {
    marginTop: 4,
    color: '#E0F0FF',
    fontSize: 12,
    textAlign: 'center',
    opacity: 0.95,
  },
  fallasText: { marginTop: 8, color: '#FA6F2A', fontSize: 14, fontWeight: 'bold', textAlign: 'center' },
  videoIdText: {
    marginTop: 8,
    color: '#E0F0FF',
    fontSize: 12,
    textAlign: 'center',
    opacity: 0.9,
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
  closeButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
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
  cardioSpacer: {
    width: '100%',
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Modal específico de Guardar
  saveModalBox: {
    backgroundColor: '#123C5D',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    width: '82%',
    elevation: 12,
  },
  saveModalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#FA6F2A',
  },
  saveLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  saveInput: {
    backgroundColor: '#FFFFFF',
    color: '#061E31',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  saveAcceptButton: {
    marginTop: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  saveAcceptText: {
    color: '#FA6F2A',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
