import React from 'react';
import { View, Text, SafeAreaView, Image, Pressable, StyleSheet, Platform, TextInput, Alert, Vibration, ScrollView, Keyboard } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio, Video } from 'expo-av';
import { Asset } from 'expo-asset';
import { Picker } from '@react-native-picker/picker';

export default function RutinasVista({ navigation, route }) {
  const iconSize = Platform.OS === 'android' ? 18 : 22;
  // Base de API (igual que en Rutinas)
  const DEFAULT_OVERRIDE = 'https://patent-hanging-consultancy-cult.trycloudflare.com';
  const [apiBase] = React.useState(() => {
    if (DEFAULT_OVERRIDE) return DEFAULT_OVERRIDE.trim();
    return 'http://localhost:3000';
  });
  const optionName = (route?.params?.optionName || 'Opción');
  const [rutinas, setRutinas] = React.useState([]);
  const [registros, setRegistros] = React.useState([]);
  const [loadError, setLoadError] = React.useState('');
  const [videos, setVideos] = React.useState([]);
  const [videoError, setVideoError] = React.useState('');
  // Helpers & maps to enable material-based overrides like in Ejercicios
  const normalizeName = (n) => {
    try {
      if (!n || typeof n !== 'string') return '';
      const strip = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return strip(n).replace(/\s+/g, ' ').trim().toLowerCase();
    } catch { return String(n || '').trim().toLowerCase(); }
  };

  const videosByKey = React.useMemo(() => {
    const m = new Map();
    try {
      videos.forEach((v, idx) => {
        const k = String(v?.identificador ?? v?.id ?? v?._id ?? idx);
        m.set(k, v);
      });
    } catch {}
    return m;
  }, [videos]);
  // En esta vista no se muestran datos de rutina; solo interfaz
  // Refs y estado para comportamiento de video como en Ejercicios
  const videoRefs = React.useRef({}); // { [id]: VideoRef }
  const [endedById, setEndedById] = React.useState({}); // { [id]: boolean }

  const [showMenu, setShowMenu] = React.useState(false);
  const [showNotifications, setShowNotifications] = React.useState(false);
  const [showConfig, setShowConfig] = React.useState(false);
  const [showRun, setShowRun] = React.useState(false);
  const [showMeditation, setShowMeditation] = React.useState(false);
  const [showDumbbell, setShowDumbbell] = React.useState(false);
  const [kg, setKg] = React.useState('');
  const [lbs, setLbs] = React.useState('');
  const streak = 10;
  const [bubbleLeft, setBubbleLeft] = React.useState(true);
  // Barra horizontal de ejercicios (Registro)
  const [showRegistroVideosDropdown, setShowRegistroVideosDropdown] = React.useState(false); // legado (no usado tras barra)
  const [selectedRegistroVideoKey, setSelectedRegistroVideoKey] = React.useState(null);
  const [registroEditEnabled, setRegistroEditEnabled] = React.useState(false);

  // Id de registro coincidente con el ejercicio seleccionado (en Registro)
  const selectedRegistroId = React.useMemo(() => {
    try {
      if (selectedRegistroVideoKey === null) return null;
      // localizar el video seleccionado por key
      let selectedVideo = null;
      for (let idx = 0; idx < displayedVideos.length; idx++) {
        const v = displayedVideos[idx];
        const vidKey = String(v?.identificador ?? v?.id ?? v?._id ?? idx);
        if (vidKey === selectedRegistroVideoKey) { selectedVideo = v; break; }
      }
      if (!selectedVideo) return null;
      const rawName = (selectedVideo?.nombre || selectedVideo?.name || '').trim();
      if (!rawName) return null;
      const norm = normalizeName(rawName);
      // 1) intentar id estable por nombre
      const stable = (docIdByEjercicio.get ? docIdByEjercicio.get(norm) : undefined) || null;
      if (stable) return String(stable);
      // 2) buscar en registros por nombre normalizado y tomar el más reciente
      const matched = (registros || []).filter(r => {
        const ej = (r?.ejercicio || r?.Ejercicio || r?.exercise || '').trim();
        return ej && normalizeName(ej) === norm;
      });
      if (matched.length === 0) return null;
      const chosen = matched.slice().sort((a,b)=>{
        const da = new Date(a?.fecha || a?.updatedAt || a?.createdAt || 0).getTime();
        const db = new Date(b?.fecha || b?.updatedAt || b?.createdAt || 0).getTime();
        return da - db;
      })[matched.length - 1];
      return String(chosen?._id || chosen?.id || '');
    } catch { return null; }
  }, [selectedRegistroVideoKey, displayedVideos, registros, docIdByEjercicio]);

  // Temporizador pequeño junto al botón Iniciar
  const [inlineTimerRunning, setInlineTimerRunning] = React.useState(false);
  const [inlineElapsed, setInlineElapsed] = React.useState(0); // segundos acumulados

  // Cardio/Descanso (mismos estados que Rutinas)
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

  // Normaliza material a etiquetas esperadas (paridad con Ejercicios)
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

  // (Se removió el dropdown de equipo en esta vista)

  const formatTime = (total) => {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => n.toString().padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const formatHMS = (total) => {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => n.toString().padStart(2, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  };

  const startVibrationLoop = () => {
    if (vibrationIntervalRef.current) return;
    if (Platform.OS === 'android') { Vibration.vibrate([0, 800, 200], true); vibrationIntervalRef.current = 'android-loop'; }
    else { vibrationIntervalRef.current = setInterval(() => { Vibration.vibrate(700); }, 1000); }
  };
  const stopVibrationLoop = () => {
    if (!vibrationIntervalRef.current) return;
    if (Platform.OS === 'android') { Vibration.cancel(); } else { clearInterval(vibrationIntervalRef.current); }
    vibrationIntervalRef.current = null;
  };

  const prepareAlarmSound = async () => {
    try {
      const module = require('./assets/alarm.mp3');
      await Asset.fromModule(module).downloadAsync();
      if (!alarmRef.current) {
        const asset = Asset.fromModule(module); await asset.downloadAsync();
        const source = asset.localUri ? { uri: asset.localUri } : module;
        const { sound } = await Audio.Sound.createAsync(source, { isLooping: true, volume: 0.0 });
        alarmRef.current = sound;
      }
      try { await alarmRef.current.playAsync(); await alarmRef.current.setIsMutedAsync(false); await alarmRef.current.setVolumeAsync(0.0); } catch {}
    } catch {}
  };
  const playAlarm = async () => {
    try {
      if (Platform.OS === 'ios') { await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true, staysActiveInBackground: false }); }
      else { await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true, staysActiveInBackground: false, shouldDuckAndroid: true, playThroughEarpieceAndroid: false }); }
      const module = require('./assets/alarm.mp3');
      if (!alarmRef.current) { try { await Asset.fromModule(module).downloadAsync(); } catch {}
        const asset = Asset.fromModule(module); const source = asset.localUri ? { uri: asset.localUri } : module;
        const { sound } = await Audio.Sound.createAsync(source, { isLooping: true, volume: 1.0 }); alarmRef.current = sound; }
      await alarmRef.current.setIsMutedAsync(false); await alarmRef.current.setVolumeAsync(1.0); await alarmRef.current.setPositionAsync(0);
      try { await alarmRef.current.playAsync(); } catch {}
      startVibrationLoop();
    } catch (e) { startVibrationLoop(); }
  };
  const stopAlarm = async () => { try { if (alarmRef.current) { await alarmRef.current.stopAsync(); await alarmRef.current.unloadAsync(); alarmRef.current = null; } stopVibrationLoop(); } catch {} };

  const handleStartTimer = () => {
    setTimerRunning(true);
    setAlarmPlayed(false);
    setTimerElapsed(0);
    prepareAlarmSound();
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

  // Pre-carga asset
  React.useEffect(() => { (async () => { try { await Asset.loadAsync([require('./assets/alarm.mp3')]); } catch {} })(); }, []);

  // Tickers (solo cuando está en ejecución, como en Rutinas)
  React.useEffect(() => {
    let i = null;
    if (showRun && timerRunning) {
      i = setInterval(() => setTimerElapsed((p) => p + 1), 1000);
    }
    return () => { if (i) clearInterval(i); };
  }, [showRun, timerRunning]);
  React.useEffect(() => {
    let i = null;
    if (showMeditation && medRunning) {
      i = setInterval(() => setMedElapsed((p) => p + 1), 1000);
    }
    return () => { if (i) clearInterval(i); };
  }, [showMeditation, medRunning]);

  // Ticker para temporizador pequeño
  React.useEffect(() => {
    let i = null;
    if (inlineTimerRunning) {
      i = setInterval(() => setInlineElapsed((p) => p + 1), 1000);
    }
    return () => { if (i) clearInterval(i); };
  }, [inlineTimerRunning]);

  // Reset de edición cuando cambia selección o pestaña
  React.useEffect(() => {
    if (bubbleLeft || selectedRegistroVideoKey === null) {
      setRegistroEditEnabled(false);
    }
  }, [bubbleLeft, selectedRegistroVideoKey]);

  // Sin carga de datos aquí; solo UI
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const tryFetch = async (url) => {
        const res = await fetch(url);
        const text = await res.text();
        let data = null;
        try { data = JSON.parse(text); } catch { data = text; }
        return { ok: res.ok, data };
      };
      try {
        // 1) Intentar /rutinas
        let { ok, data } = await tryFetch(`${apiBase}/rutinas`);
        if (!ok) {
          // 2) Intentar /rutinas/all
          ({ ok, data } = await tryFetch(`${apiBase}/rutinas/all`));
        }
        if (!ok) {
          // 3) Fallback: /rutinas/first (lo envolvemos como arreglo)
          ({ ok, data } = await tryFetch(`${apiBase}/rutinas/first`));
          if (ok && data && data.ok && data.item) {
            data = [data.item];
          }
        }
        if (!cancelled) {
          if (ok && Array.isArray(data)) {
            setRutinas(data);
            setLoadError('');
          } else if (!ok && data && data.ok && Array.isArray(data.items)) {
            setRutinas(data.items);
            setLoadError('');
          } else if (ok && data && data.ok && Array.isArray(data.items)) {
            setRutinas(data.items);
            setLoadError('');
          } else {
            setLoadError('No se pudieron cargar rutinas');
          }
        }
      } catch (e) {
        if (!cancelled) setLoadError(String(e && e.message ? e.message : e));
      }
    })();
    return () => { cancelled = true; };
  }, [apiBase]);

  // Cargar registros (tomar todos; ya no filtramos por collection)
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Intentar endpoint general
        const res = await fetch(`${apiBase}/registros`);
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        let items = [];
        if (res.ok && Array.isArray(json)) items = json;
        else if (res.ok && Array.isArray(json?.items)) items = json.items;
        else if (json && Array.isArray(json?.records)) items = json.records;
        // No filtramos por collection: usamos todos para machear por nombre de ejercicio
        setRegistros(items);
      } catch (e) {
        // no bloquear la UI, solo no cargar registros
      }
    })();
    return () => { cancelled = true; };
  }, [apiBase]);

  const reloadRegistros = React.useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/registros`);
      const json = await res.json().catch(() => ({}));
      let items = [];
      if (res.ok && Array.isArray(json)) items = json;
      else if (res.ok && Array.isArray(json?.items)) items = json.items;
      else if (json && Array.isArray(json?.records)) items = json.records;
      setRegistros(items);
    } catch {}
  }, [apiBase]);

  // registros fetch removed per user request

  // Cargar catálogo de videos para poder cruzar por id
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBase}/vids`);
        const json = await res.json().catch(() => ({}));
        if (!cancelled) {
          if (res.ok && Array.isArray(json?.items)) setVideos(json.items);
          else if (res.ok && Array.isArray(json)) setVideos(json);
          else setVideos([]);
        }
      } catch (e) {
        if (!cancelled) setVideoError(String(e?.message || e));
      }
    })();
    return () => { cancelled = true; };
  }, [apiBase]);

  // Derivar lista de ids de ejercicios y cruzar con videos
  const selectedRoutineParam = React.useMemo(() => {
    return (route?.params?.routine ?? route?.params?.item) || null;
  }, [route?.params]);

  const exerciseIds = React.useMemo(() => {
    try {
      const fromRoutine = (r) => {
        if (!r) return [];
        const arr = r?.ejercicios || r?.exercises || r?.exercise || [];
        if (!Array.isArray(arr)) return [];
        return arr.map((e) => {
          if (typeof e === 'string' || typeof e === 'number') return String(e);
          if (e && typeof e === 'object') return String(e.id ?? e._id ?? e.identificador ?? e.videoId ?? e.video_id ?? '');
          return '';
        }).filter(Boolean);
      };

      if (selectedRoutineParam) {
        // If a specific routine was passed via navigation, show only its exercises
        return Array.from(new Set(fromRoutine(selectedRoutineParam)));
      }

      // Fallback: combine all rutinas and registros
      const combinedRoutines = (rutinas || []).concat((registros || []).map((r) => r?.item ?? r));
      const all = combinedRoutines.flatMap((r) => fromRoutine(r));
      return Array.from(new Set(all));
    } catch { return []; }
  }, [rutinas, registros, selectedRoutineParam]);

  const videosById = React.useMemo(() => {
    const m = new Map();
    try {
      videos.forEach((v, idx) => {
        const k = String(v?.identificador ?? v?.id ?? v?._id ?? idx);
        m.set(k, v);
      });
    } catch {}
    return m;
  }, [videos]);

  const matchingVideos = React.useMemo(() => {
    const list = [];
    const seen = new Set();
    exerciseIds.forEach((id) => {
      const v = videosById.get(String(id));
      if (v && !seen.has(String(id))) {
        seen.add(String(id));
        list.push(v);
      }
    });
    return list;
  }, [exerciseIds, videosById]);

  // displayedVideos: first occurrence per normalized name (dedupe by name)
  const displayedVideos = React.useMemo(() => {
    const out = [];
    const seenNames = new Set();
    (matchingVideos || []).forEach((v, idx) => {
      const nm = normalizeName(v?.nombre || v?.name || '');
      if (!seenNames.has(nm)) {
        seenNames.add(nm);
        out.push(v);
      }
    });
    return out;
  }, [matchingVideos]);

  // override/no-compatible state per displayed vidKey
  const [overrideByKey, setOverrideByKey] = React.useState({});
  const [noCompatibleByKey, setNoCompatibleByKey] = React.useState({});
  const [registroValuesByVideo, setRegistroValuesByVideo] = React.useState({});
  const registroUpdateTimers = React.useRef({});
  const autoPersistTimers = React.useRef({});
  const [registroIdByName, setRegistroIdByName] = React.useState({});

  // Mapa: nombre normalizado del ejercicio -> id de registro
  const docIdByEjercicio = React.useMemo(() => {
    const m = new Map();
    try {
      (registros || []).forEach(r => {
        const nm = normalizeName(r?.ejercicio || r?.Ejercicio || r?.exercise || '');
        const id = r?._id || r?.id;
        if (nm && id) m.set(nm, String(id));
      });
    } catch {}
    return m;
  }, [registros]);

  // Actualizar mapa estable (solo si no existe o si fecha es más reciente)
  React.useEffect(() => {
    setRegistroIdByName(prev => {
      const next = { ...prev };
      (registros || []).forEach(r => {
        const raw = (r?.ejercicio || r?.Ejercicio || r?.exercise || '').trim();
        if (!raw) return;
        const key = normalizeName(raw);
        const id = r?._id || r?.id;
        if (!id) return;
        // Seleccionar el más reciente por fecha
        const fechaStr = r?.fecha || r?.createdAt || r?.updatedAt;
        const existingId = next[key];
        if (!existingId) {
          next[key] = String(id);
        } else {
          // si múltiples, comparar fecha
          const existingDoc = registros.find(x => String(x._id||x.id) === existingId);
          const existingFecha = existingDoc?.fecha || existingDoc?.createdAt || existingDoc?.updatedAt;
          const currentDate = fechaStr ? new Date(fechaStr).getTime() : 0;
          const existingDate = existingFecha ? new Date(existingFecha).getTime() : 0;
          if (currentDate >= existingDate) next[key] = String(id);
        }
      });
      return next;
    });
  }, [registros]);

  const getStableRegistroId = React.useCallback((videoNameRaw) => {
    if (!videoNameRaw) return null;
    const key = normalizeName(videoNameRaw.trim());
    return registroIdByName[key] || null;
  }, [registroIdByName]);

  // Localizador exacto de registro por nombre crudo (para evitar usar cierre stale)
  const findRegistroExact = React.useCallback((rawName) => {
    if (!rawName) return null;
    const trimmed = rawName.trim();
    for (let i = 0; i < registros.length; i++) {
      const r = registros[i];
      const ej = (r?.ejercicio || r?.Ejercicio || r?.exercise || '').trim();
      if (!ej) continue;
      if (ej.localeCompare(trimmed, undefined, { sensitivity: 'accent' }) === 0 || ej.toLowerCase() === trimmed.toLowerCase()) {
        return r;
      }
    }
    return null;
  }, [registros]);

  // Helper para extraer valores flexibles de un registro
  const getRegistroField = (reg, canonical) => {
    if (!reg || typeof reg !== 'object') return undefined;
    const variantsMap = {
      peso: ['peso','Peso','weight','pesoKg','peso_kg','kg'],
      series: ['series','Series','sets','set'],
      repeticiones: ['repeticiones','Repeticiones','reps','Reps','rep','Rep'],
      pr: ['pr','PR','personal_record','personalRecord','record','maxRecord'],
      rm: ['rm','RM','rmValue','one_rep_max','oneRepMax','max','1rm','oneRM'],
    };
    const wanted = variantsMap[canonical] || [canonical];
    // Búsqueda directa primero
    for (const w of wanted) {
      if (reg[w] !== undefined) return reg[w];
    }
    // Búsqueda case-insensitive
    try {
      const lowerWanted = wanted.map(w => w.toLowerCase());
      for (const [k,v] of Object.entries(reg)) {
        if (lowerWanted.includes(k.toLowerCase())) return v;
      }
    } catch {}
    // Si existe arreglo 'registro', buscar dentro (tomar último valor definido)
    try {
      const arr = reg.registro || reg.Registro || reg.logs || reg.historial;
      if (Array.isArray(arr)) {
        for (let i = arr.length - 1; i >= 0; i--) {
          const entry = arr[i];
          if (entry && typeof entry === 'object') {
            // Búsqueda directa en la entrada
            for (const w of wanted) { if (entry[w] !== undefined) return entry[w]; }
            const lowerWanted = wanted.map(w => w.toLowerCase());
            // Búsqueda case-insensitive
            for (const [k,v] of Object.entries(entry)) { if (lowerWanted.includes(k.toLowerCase()) && v !== undefined) return v; }
            // Normalización avanzada (eliminar caracteres no alfanuméricos)
            const normalizeKey = (k) => k.toLowerCase().replace(/[^a-z0-9]/g,'');
            const normalizedWanted = lowerWanted.map(k => k.replace(/[^a-z0-9]/g,''));
            for (const [k,v] of Object.entries(entry)) {
              if (normalizedWanted.includes(normalizeKey(k)) && v !== undefined) return v;
            }
            // Revisión de sub-objetos anidados
            for (const [k,sub] of Object.entries(entry)) {
              if (sub && typeof sub === 'object' && !Array.isArray(sub)) {
                for (const w of wanted) { if (sub[w] !== undefined) return sub[w]; }
                for (const [kk,vv] of Object.entries(sub)) { if (lowerWanted.includes(kk.toLowerCase()) && vv !== undefined) return vv; }
                for (const [kk,vv] of Object.entries(sub)) { if (normalizedWanted.includes(normalizeKey(kk)) && vv !== undefined) return vv; }
              }
            }
          }
        }
      }
      // Caso: 'registro' es un objeto único (no arreglo) como en tu captura
      if (arr && typeof arr === 'object' && !Array.isArray(arr)) {
        const entry = arr;
        for (const w of wanted) { if (entry[w] !== undefined) return entry[w]; }
        const lowerWanted = wanted.map(w => w.toLowerCase());
        for (const [k,v] of Object.entries(entry)) { if (lowerWanted.includes(k.toLowerCase()) && v !== undefined) return v; }
        const normalizeKey = (k) => k.toLowerCase().replace(/[^a-z0-9]/g,'');
        const normalizedWanted = lowerWanted.map(k => k.replace(/[^a-z0-9]/g,''));
        for (const [k,v] of Object.entries(entry)) { if (normalizedWanted.includes(normalizeKey(k)) && v !== undefined) return v; }
        // Sub-objetos internos
        for (const [k,sub] of Object.entries(entry)) {
          if (sub && typeof sub === 'object' && !Array.isArray(sub)) {
            for (const w of wanted) { if (sub[w] !== undefined) return sub[w]; }
            for (const [kk,vv] of Object.entries(sub)) { if (lowerWanted.includes(kk.toLowerCase()) && vv !== undefined) return vv; }
            for (const [kk,vv] of Object.entries(sub)) { if (normalizedWanted.includes(normalizeKey(kk)) && vv !== undefined) return vv; }
          }
        }
      }
    } catch {}
    return undefined;
  };

  // PATCH helper para actualizar un campo dentro de registro
  const persistRegistroField = async (regDocOrId, field, value, ejercicioName, snapshotStats) => {
    try {
      let newVal = value;
      if (newVal === '' || newVal === null || newVal === undefined) newVal = '-';
      if (typeof newVal === 'string' && /^\d+(\.\d+)?$/.test(newVal.trim())) newVal = Number(newVal.trim());
      const regDoc = typeof regDocOrId === 'object' ? regDocOrId : null;
      const regId = typeof regDocOrId === 'string' ? regDocOrId : (regDoc?._id || regDoc?.id || null);
      if (!regId) {
        if (!ejercicioName) return;
        const base = snapshotStats || {};
        const entry = {
          peso: field === 'peso' ? newVal : (base.peso ?? '-'),
          series: field === 'series' ? newVal : (base.series ?? '-'),
          repeticiones: field === 'repeticiones' ? newVal : (base.repeticiones ?? '-'),
          pr: field === 'pr' ? newVal : (base.pr ?? '-'),
          rm: field === 'rm' ? newVal : (base.rm ?? '-'),
        };
        const body = { ejercicio: ejercicioName, fecha: new Date().toISOString(), registro: [entry] };
        const createRes = await fetch(`${apiBase}/registros`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!createRes.ok) return;
        let created; try { created = await createRes.json(); } catch { created = body; }
        setRegistros(prev => [...prev, created]);
        // Registrar id estable
        const key = normalizeName(ejercicioName);
        setRegistroIdByName(p => ({ ...p, [key]: String(created._id || created.id || '') }));
        return;
      }
      const current = regDoc || registros.find(r => String(r._id||r.id) === String(regId)) || {};
      const currentRegistro = current.registro || current.Registro || current.logs || current.historial;
      let bodyRegistro;
      if (Array.isArray(currentRegistro)) {
        const clone = currentRegistro.map(e => (e && typeof e === 'object' ? { ...e } : e));
        if (clone.length === 0) clone.push({ [field]: newVal }); else {
          const idx = clone.length - 1;
          if (!clone[idx] || typeof clone[idx] !== 'object') clone[idx] = {};
          clone[idx][field] = newVal;
        }
        bodyRegistro = clone;
      } else if (currentRegistro && typeof currentRegistro === 'object') {
        bodyRegistro = { ...currentRegistro, [field]: newVal };
      } else {
        bodyRegistro = { [field]: newVal };
      }
      const res = await fetch(`${apiBase}/registros/${regId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ registro: bodyRegistro }) });
      if (!res.ok) return;
      setRegistros(prev => prev.map(r => (String(r._id||r.id) === String(regId) ? { ...r, registro: bodyRegistro } : r)));
      const key = normalizeName(ejercicioName || '');
      if (key && !registroIdByName[key]) {
        setRegistroIdByName(p => ({ ...p, [key]: String(regId) }));
      }
    } catch {}
  };

  // Obtener nombre de ejercicio desde un registro (robusto)
  const getRegistroEjercicioNombre = (r) => {
    if (!r || typeof r !== 'object') return '';
    const candidates = [r.ejercicio, r.Ejercicio, r.exercise, r.nombreEjercicio, r.nombre_ejercicio, r.nombre, r.name];
    for (const c of candidates) {
      if (c && typeof c === 'string' && c.trim().length > 0) return normalizeName(c);
    }
    return '';
  };

  // Mapa primer registro por ejercicio
  const registroByEjercicio = React.useMemo(() => {
    const map = new Map();
    try {
      registros.forEach((r) => {
        const key = getRegistroEjercicioNombre(r);
        if (!key) return;
        if (!map.has(key)) map.set(key, r);
      });
    } catch {}
    return map;
  }, [registros]);

  // Mapa lista completa por ejercicio
  const registrosListaPorEjercicio = React.useMemo(() => {
    const map = new Map();
    try {
      registros.forEach((r) => {
        const key = getRegistroEjercicioNombre(r);
        if (!key) return;
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(r);
      });
    } catch {}
    return map;
  }, [registros]);

  const updateRegistroValue = (vidKey, field, value) => {
    setRegistroValuesByVideo((prev) => {
      const current = prev[vidKey] || {};
      return { ...prev, [vidKey]: { ...current, [field]: value } };
    });
  };

  const findCompatibleVideo = (vidKey, desiredMaterial) => {
    try {
      const base = videosByKey.get(String(vidKey));
      const targetName = normalizeName(base?.nombre || base?.name || '');
      if (!targetName) return null;
      for (const v of videos) {
        if (normalizeName(v?.nombre || v?.name || '') === targetName && normalizeMaterial(v?.material) === normalizeMaterial(desiredMaterial)) {
          return v;
        }
      }
    } catch {}
    return null;
  };

  // Nota: la inicialización de equipo por id se eliminó porque quitamos el dropdown.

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
  const handleLogout = async () => {
    try { await AsyncStorage.removeItem('usuario'); await AsyncStorage.removeItem('contraseña'); } catch {}
    if (typeof navigation !== 'undefined') { navigation.reset({ index: 0, routes: [{ name: 'PantallaNueva' }] }); }
  };

  const handleCloseRun = async () => {
    try {
      if (pickersLocked) {
        await saveLockedTime(timerMinutes, timerSeconds);
      }
    } catch (e) {}
    setShowRun(false);
    setTimerRunning(false);
    setTimerElapsed(0);
    setAlarmPlayed(false);
    stopAlarm();
  };

  const handleCloseMeditation = async () => {
    try {
      if (medPickersLocked) {
        await saveDescansoLockedTime(medMinutes, medSeconds);
      }
    } catch (e) {}
    setShowMeditation(false);
    setMedRunning(false);
    setMedElapsed(0);
    setMedAlarmPlayed(false);
    stopAlarm();
  };

  // Conversor kg/lbs (paridad con Ejercicios)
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

        {/* Contenido desplazable */}
  <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
          {/* Encabezado tipo "pill" mostrando opción elegida y Registro */}
          <View style={styles.topPillContainer}>
            <View style={styles.topPill}>
              <View style={[styles.topPillBubble, bubbleLeft ? styles.topPillBubbleLeft : styles.topPillBubbleRight]} />
              <View style={styles.topPillRow}>
                <Pressable style={styles.topPillCol} onPress={() => setBubbleLeft(true)}>
                  <Text style={styles.topPillText} numberOfLines={2} ellipsizeMode="tail">{optionName}</Text>
                </Pressable>
                <Pressable style={styles.topPillCol} onPress={() => setBubbleLeft(false)}>
                  <Text style={styles.topPillText} numberOfLines={2} ellipsizeMode="tail">Registro</Text>
                </Pressable>
              </View>
            </View>
            {/* Barra horizontal de ejercicios en modo Registro */}
            {!bubbleLeft && (
              <View style={styles.registroBarContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.registroBarScrollContent} style={{flex:1}}>
                  {/* Botón Todos */}
                  <Pressable
                    key="rvddl-todos"
                    style={[styles.registroExercisePill, selectedRegistroVideoKey === null && styles.registroExercisePillSelected]}
                    onPress={() => setSelectedRegistroVideoKey(null)}
                    accessibilityLabel="Mostrar todos los ejercicios"
                  >
                    <Text style={[styles.registroExercisePillText, selectedRegistroVideoKey === null && styles.registroExercisePillTextSelected]}>Todos</Text>
                    {selectedRegistroVideoKey === null && (
                      <MaterialCommunityIcons name="check-circle" size={16} color="#4CAF50" style={{marginLeft:6}} />
                    )}
                  </Pressable>
                  {displayedVideos.map((v, idx) => {
                    const vidKey = String(v?.identificador ?? v?.id ?? v?._id ?? idx);
                    const nombre = v?.nombre || v?.name || `Video ${idx+1}`;
                    const selected = selectedRegistroVideoKey === vidKey;
                    return (
                      <Pressable
                        key={`rvbar-${vidKey}`}
                        style={[styles.registroExercisePill, selected && styles.registroExercisePillSelected]}
                        onPress={() => setSelectedRegistroVideoKey(vidKey)}
                        accessibilityLabel={`Seleccionar ejercicio ${nombre}`}
                      >
                        <Text style={[styles.registroExercisePillText, selected && styles.registroExercisePillTextSelected]} numberOfLines={1}>{nombre}</Text>
                        {selected && (
                          <MaterialCommunityIcons name="check-circle" size={16} color="#4CAF50" style={{marginLeft:6}} />
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {selectedRegistroVideoKey !== null && (
                  <Pressable
                    style={[styles.editToggleButton, registroEditEnabled && styles.editToggleButtonActive]}
                    onPress={() => setRegistroEditEnabled((p) => !p)}
                    accessibilityLabel={registroEditEnabled ? 'Desactivar edición' : 'Activar edición'}
                  >
                    <MaterialCommunityIcons name="pencil" size={18} color={registroEditEnabled ? '#FFFFFF' : '#FA6F2A'} />
                  </Pressable>
                )}
              </View>
            )}
            {/* Id debajo del botón de editar eliminado por solicitud */}
          </View>

          {/* Contenedor de datos: solo ejercicios */}
          <View style={styles.dataContainer}>
            {/* (Se removió la lista de rutinas mostrada arriba) */}
          {!loadError && (
            <View style={{ width: '100%' }}>
              {/* Mostrar por registro los ejercicios referenciados (comparar ids con videosById) */}
              {/* Registros list removed per user request */}
              {matchingVideos.length === 0 ? (
                <Text style={styles.itemText}>{videoError ? `Error videos: ${videoError}` : 'Sin coincidencias'}</Text>
              ) : (
                (bubbleLeft ? displayedVideos : (selectedRegistroVideoKey ? displayedVideos.filter((v, idx2) => String(v?.identificador ?? v?.id ?? v?._id ?? idx2) === selectedRegistroVideoKey) : displayedVideos)).map((v, idx) => {
                  const vidKey = String(v?.identificador ?? v?.id ?? v?._id ?? idx);
                  const source = overrideByKey[vidKey] ?? v;
                  const isNoCompatible = !!noCompatibleByKey[vidKey];
                  const showMeta = bubbleLeft; // solo mostrar metadata cuando está seleccionada la rutina (burbuja izquierda)
                  const canEdit = (!showMeta) && (selectedRegistroVideoKey !== null) && registroEditEnabled; // En modo Registro, no 'Todos' y con edición activada
                  return (
                    <View key={vidKey} style={[styles.videoItem]}>
                      <Text style={styles.videoName}>{source?.nombre || source?.name || `Video ${vidKey}`}</Text>
                      <Pressable
                        style={styles.videoBox}
                        onPress={async () => {
                          if (isNoCompatible) return;
                          try {
                            const ref = videoRefs.current[vidKey];
                            if (!ref) return;
                            const status = await ref.getStatusAsync();
                            if (!status?.isLoaded) {
                              await ref.loadAsync({ uri: source?.url }, { shouldPlay: true, isLooping: false }, true);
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
                        {!isNoCompatible ? (
                          <Video
                            source={{ uri: source?.url }}
                            style={styles.video}
                            ref={(r) => { if (r) videoRefs.current[vidKey] = r; else delete videoRefs.current[vidKey]; }}
                            useNativeControls={false}
                            resizeMode="contain"
                            shouldPlay={false}
                            isLooping={false}
                            onPlaybackStatusUpdate={(s) => { if (s?.isLoaded && s.didJustFinish) { setEndedById((p) => ({ ...p, [vidKey]: true })); } }}
                            onError={(e) => setVideoError(String(e?.message || e))}
                          />
                        ) : (
                          <View style={styles.overlayBox}><Text style={styles.overlayText}>Contenido inexistente</Text></View>
                        )}
                      </Pressable>
                      {/* Dropdown de equipo eliminado en RutinasVista */}
                      {!showMeta && (
                        (() => {
                          // Comparación directa: registros.ejercicio == nombre del video (vid.nombre)
                          const videoNameRaw = (source?.nombre || source?.name || '').trim();
                          if (!videoNameRaw) return null;
                          // Caso-insensible y sin espacios extremos
                          const videoNameNormalized = normalizeName(videoNameRaw);
                          const matched = registros.filter(r => {
                            const ej = (r?.ejercicio || r?.Ejercicio || r?.exercise || '').trim();
                            if (!ej) return false;
                            return normalizeName(ej) === videoNameNormalized;
                          });
                          const stableId = (docIdByEjercicio.get ? docIdByEjercicio.get(videoNameNormalized) : undefined) || null;
                          const fmt = (v) => (v === undefined || v === null || v === '' ? '-' : String(v));
                          const aggField = (canonical) => {
                            for (let i = matched.length - 1; i >= 0; i--) {
                              const val = getRegistroField(matched[i], canonical);
                              if (val !== undefined && val !== null && val !== '') return val;
                            }
                            return '';
                          };
                          const pesoRaw = aggField('peso');
                          const seriesRaw = aggField('series');
                          const repsRaw = aggField('repeticiones');
                          const prRaw = aggField('pr');
                          const rmRaw = aggField('rm');
                          const key = videoNameRaw; // usar nombre como key
                          const currentValues = registroValuesByVideo[key] || {};
                          const baseOrEmpty = (raw) => (raw === undefined || raw === null || raw === '' ? '' : String(raw));
                          const displayOrLocal = (raw, f) => (currentValues[f] !== undefined ? String(currentValues[f]) : baseOrEmpty(raw));
                          // Determinar id exacto del registro a usar (el más reciente por fecha si hay varios)
                          let chosenDoc = null;
                          if (stableId) {
                            chosenDoc = registros.find(r => String(r._id||r.id) === String(stableId)) || null;
                          }
                          if (!chosenDoc) {
                            if (matched.length === 1) {
                              chosenDoc = matched[0];
                            } else if (matched.length > 1) {
                              chosenDoc = matched.slice().sort((a,b)=>{
                                const da = new Date(a?.fecha || a?.updatedAt || a?.createdAt || 0).getTime();
                                const db = new Date(b?.fecha || b?.updatedAt || b?.createdAt || 0).getTime();
                                return da - db;
                              })[matched.length - 1];
                            }
                          }
                          const resolvedId = chosenDoc?._id || chosenDoc?.id || stableId || null;
                          const handleChange = (f, val) => {
                            updateRegistroValue(key, f, val);
                          };
                          const snapshotStats = {
                            peso: displayOrLocal(pesoRaw,'peso'),
                            series: displayOrLocal(seriesRaw,'series'),
                            repeticiones: displayOrLocal(repsRaw,'repeticiones'),
                            pr: displayOrLocal(prRaw,'pr'),
                            rm: displayOrLocal(rmRaw,'rm'),
                          };
                          const autoSave = (f, val) => {
                            updateRegistroValue(key, f, val);
                            const snap = {
                              peso: f==='peso'?val:displayOrLocal(pesoRaw,'peso'),
                              series: f==='series'?val:displayOrLocal(seriesRaw,'series'),
                              repeticiones: f==='repeticiones'?val:displayOrLocal(repsRaw,'repeticiones'),
                              pr: f==='pr'?val:displayOrLocal(prRaw,'pr'),
                              rm: f==='rm'?val:displayOrLocal(rmRaw,'rm'),
                            };
                            const timerKey = key+':'+f;
                            if (autoPersistTimers.current[timerKey]) clearTimeout(autoPersistTimers.current[timerKey]);
                            autoPersistTimers.current[timerKey] = setTimeout(()=>{
                              // Guardar usando exactamente el id mostrado debajo del recuadro (chosenDoc)
                              persistRegistroField(resolvedId || null, f, val, videoNameRaw, snap);
                            }, 350);
                          };
                          return (
                            <View style={styles.registroStatsContainer}>
                              <View style={styles.registroStatRowStatic}>
                                <Text style={styles.registroStatLabelStatic}>Peso:</Text>
                                {canEdit ? (
                                  <TextInput
                                    style={styles.registroStatValueStatic}
                                    keyboardType="numeric"
                                    value={displayOrLocal(pesoRaw,'peso')}
                                    onChangeText={(t)=>autoSave('peso',t)}
                                    selection={{ start: displayOrLocal(pesoRaw,'peso').length, end: displayOrLocal(pesoRaw,'peso').length }}
                                    placeholder="-"
                                    returnKeyType="done"
                                  />
                                ) : (
                                  <Text style={styles.registroStatValueStatic}>{displayOrLocal(pesoRaw,'peso') || '-'}</Text>
                                )}
                              </View>
                              <View style={styles.registroStatRowStatic}>
                                <Text style={styles.registroStatLabelStatic}>Series:</Text>
                                {canEdit ? (
                                  <TextInput
                                    style={styles.registroStatValueStatic}
                                    keyboardType="numeric"
                                    value={displayOrLocal(seriesRaw,'series')}
                                    onChangeText={(t)=>autoSave('series',t)}
                                    selection={{ start: displayOrLocal(seriesRaw,'series').length, end: displayOrLocal(seriesRaw,'series').length }}
                                    placeholder="-"
                                    returnKeyType="done"
                                  />
                                ) : (
                                  <Text style={styles.registroStatValueStatic}>{displayOrLocal(seriesRaw,'series') || '-'}</Text>
                                )}
                              </View>
                              <View style={styles.registroStatRowStatic}>
                                <Text style={styles.registroStatLabelStatic}>Repeticiones:</Text>
                                {canEdit ? (
                                  <TextInput
                                    style={styles.registroStatValueStatic}
                                    keyboardType="numeric"
                                    value={displayOrLocal(repsRaw,'repeticiones')}
                                    onChangeText={(t)=>autoSave('repeticiones',t)}
                                    selection={{ start: displayOrLocal(repsRaw,'repeticiones').length, end: displayOrLocal(repsRaw,'repeticiones').length }}
                                    placeholder="-"
                                    returnKeyType="done"
                                  />
                                ) : (
                                  <Text style={styles.registroStatValueStatic}>{displayOrLocal(repsRaw,'repeticiones') || '-'}</Text>
                                )}
                              </View>
                              <View style={styles.registroStatRowTwoStatic}>
                                <View style={[styles.registroStatRowHalfStatic, {marginRight:8}]}> 
                                  <Text style={styles.registroStatLabelStatic}>PR:</Text>
                                  {canEdit ? (
                                    <TextInput
                                      style={styles.registroStatValueStatic}
                                      keyboardType="numeric"
                                      value={displayOrLocal(prRaw,'pr')}
                                      onChangeText={(t)=>autoSave('pr',t)}
                                      selection={{ start: displayOrLocal(prRaw,'pr').length, end: displayOrLocal(prRaw,'pr').length }}
                                      placeholder="-"
                                      returnKeyType="done"
                                    />
                                  ) : (
                                    <Text style={styles.registroStatValueStatic}>{displayOrLocal(prRaw,'pr') || '-'}</Text>
                                  )}
                                </View>
                                <View style={styles.registroStatRowHalfStatic}> 
                                  <Text style={styles.registroStatLabelStatic}>RM:</Text>
                                  {canEdit ? (
                                    <TextInput
                                      style={styles.registroStatValueStatic}
                                      keyboardType="numeric"
                                      value={displayOrLocal(rmRaw,'rm')}
                                      onChangeText={(t)=>autoSave('rm',t)}
                                      selection={{ start: displayOrLocal(rmRaw,'rm').length, end: displayOrLocal(rmRaw,'rm').length }}
                                      placeholder="-"
                                      returnKeyType="done"
                                    />
                                  ) : (
                                    <Text style={styles.registroStatValueStatic}>{displayOrLocal(rmRaw,'rm') || '-'}</Text>
                                  )}
                                </View>
                              </View>
                              {/* id del registro coincidente debajo de PR/RM para cada ejercicio */}
                              {!showMeta && (
                                <>
                                  <Text style={styles.videoIdText}>id: {resolvedId ? String(resolvedId) : '-'}</Text>
                                  {selectedRegistroVideoKey === vidKey ? (() => {
                                    const normSelected = normalizeName(videoNameRaw);
                                    const hasMatch = (registros || []).some(r => {
                                      const ej = (r?.ejercicio || r?.Ejercicio || r?.exercise || '').trim();
                                      return ej && normalizeName(ej) === normSelected;
                                    });
                                    return (
                                      <Text style={hasMatch ? styles.coincideText : styles.noCoincideText}>
                                        {hasMatch ? 'si coincide' : 'no coincide'}
                                      </Text>
                                    );
                                  })() : null}
                                </>
                              )}
                            </View>
                          );
                        })()
                      )}
                      {showMeta && !isNoCompatible && typeof source?.descripcion === 'string' && source.descripcion.trim() ? (
                        <Text style={styles.descriptionText}>{source.descripcion.trim()}</Text>
                      ) : null}
                      {showMeta && (
                        <>
                          <Text style={styles.errorsTitleText}>Errores comunes:</Text>
                          {isNoCompatible ? (
                            <View style={styles.errorsList}>
                              <Text style={styles.errorsText}>Contenido inexistente</Text>
                            </View>
                          ) : (() => {
                            const val = source?.errores;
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
                            return (
                              <View style={styles.errorsList}>
                                {lines.map((ln, i) => (
                                  <Text key={i} style={styles.errorsText}>• {ln}</Text>
                                ))}
                              </View>
                            );
                          })()}
                        </>
                      )}
                      
                      {showMeta && (() => {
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
                      {showMeta && (() => {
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
                      {showMeta && (() => {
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
                      {showMeta && (() => {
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
                    </View>
                  );
                })
              )}
            </View>
          )}
        </View>
        </ScrollView>

        {/* Vista sin datos: solo fondo y menú */}
      </View>

      {/* Menú tres puntos */}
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

      {/* Botón flotante de menú (tres puntos) en esquina inferior derecha */}
      {/* Botón flotante Iniciar a la izquierda */}
      <View style={[styles.iniciarFloatingContainer, { flexDirection: 'row', alignItems: 'center' }]} pointerEvents="box-none">
        <Pressable
          style={styles.iniciarButtonWhite}
          onPress={() => {
            if (!inlineTimerRunning) {
              setInlineElapsed(0);
              setInlineTimerRunning(true);
            } else {
              setInlineTimerRunning(false);
            }
          }}
          accessibilityLabel={inlineTimerRunning ? 'Terminar temporizador' : 'Iniciar temporizador'}
        >
          <Text style={styles.iniciarText}>{inlineTimerRunning ? 'Terminar' : 'Iniciar'}</Text>
        </Pressable>
        <View style={styles.inlineTimerPill}>
          <Text style={styles.inlineTimerText}>{formatHMS(inlineElapsed)}</Text>
        </View>
      </View>

      {/* Botón flotante de menú (tres puntos) a la derecha */}
      <View style={styles.menuFloatingContainer} pointerEvents="box-none">
        <Pressable style={styles.iconCircleWhite} onPress={() => setShowMenu(true)} accessibilityLabel="Abrir menú">
          <MaterialCommunityIcons name="dots-vertical" size={iconSize} color="#FA6F2A" />
        </Pressable>
      </View>

      {/* Configuración */}
      {showConfig && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setShowConfig(false)} />
          <View style={[styles.modalBox, { minHeight: 350 }]}>
            <Text style={styles.modalTitle}>Configuración</Text>
            <View style={styles.menuOptionsContainer}>
              <Pressable style={styles.menuOption} onPress={() => { setShowConfig(false); }}>
                <MaterialCommunityIcons name="account" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                <Text style={styles.menuOptionText}>Cuenta</Text>
              </Pressable>
              <Pressable style={styles.menuOption} onPress={() => { setShowConfig(false); }}>
                <MaterialCommunityIcons name="database" size={28} color="#FA6F2A" style={{marginRight: 12}} />
                <Text style={styles.menuOptionText}>Datos</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* Cardio */}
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

      {/* Descanso (igual que Cardio) */}
      {showMeditation && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={handleCloseMeditation} />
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

      {/* Conversor (dumbbell) */}
      {showDumbbell && (
        <View style={styles.modalOverlay}>
          <Pressable style={{position:'absolute',top:0,left:0,right:0,bottom:0}} onPress={() => setShowDumbbell(false)} />
          <View style={styles.miniModalBox}>
            <Text style={styles.modalTitle}>Conversor</Text>
            <View style={{marginVertical:8,alignItems:'center',width:'100%'}}>
              <Text style={{fontSize:16,marginBottom:6}}>Kilogramos (kg):</Text>
              <View style={{flexDirection:'row',alignItems:'center',marginBottom:8,width:'100%',justifyContent:'center'}}>
                <TextInput style={{borderWidth:1,borderColor:'#ccc',borderRadius:8,padding:8,fontSize:16,backgroundColor:'#fff',width:'60%'}} keyboardType="numeric" value={kg} onChangeText={handleKgChange} placeholder="0" />
                <Text style={{marginLeft:10,fontSize:16,minWidth:32,textAlign:'right'}}>kg</Text>
              </View>
              <Text style={{fontSize:16,marginVertical:6}}>Libras (lbs):</Text>
              <View style={{flexDirection:'row',alignItems:'center',marginBottom:8,width:'100%',justifyContent:'center'}}>
                <TextInput style={{borderWidth:1,borderColor:'#ccc',borderRadius:8,padding:8,fontSize:16,backgroundColor:'#fff',width:'60%'}} keyboardType="numeric" value={lbs} onChangeText={handleLbsChange} placeholder="0" />
                <Text style={{marginLeft:10,fontSize:16,minWidth:32,textAlign:'right'}}>lbs</Text>
              </View>
              <View style={{alignItems:'center',marginTop:12}}>
                <Pressable onPress={Keyboard.dismiss}>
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
  root: { flex: 1, backgroundColor: '#061E31' },
  safeTop: { backgroundColor: '#061E31', paddingTop: Platform.OS === 'android' ? 0 : 0 },
  container: { flex: 1, backgroundColor: '#0E2F4A' },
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
  iniciarButtonWhite: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 6,
  },
  iniciarText: {
    color: '#FA6F2A',
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    fontSize: 20,
  },
  // Dropdown Registro
  registroDropdownContainer: { width: '80%', maxWidth: 420, marginTop: 12 },
  registroDropdownBar: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 6,
  },
  registroDropdownLabel: { color: '#FA6F2A', fontSize: 16, fontWeight: 'bold', letterSpacing: 0.5 },
  registroDropdownList: {
    marginTop: 8,
    backgroundColor: '#0E2F4A',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(250,111,42,0.35)'
  },
  registroDropdownEmpty: { color: '#FFFFFF', fontSize: 14, textAlign: 'center', paddingVertical: 8 },
  registroDropdownItem: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#123C5D',
    marginBottom: 6,
  },
  registroDropdownItemSelected: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  registroDropdownItemTextSelected: { color: '#061E31' },
  // Barra horizontal nueva
  registroBarContainer: { width: '92%', alignSelf: 'center', marginTop: 14, flexDirection: 'row', alignItems: 'center' },
  registroBarScrollContent: { paddingHorizontal: 4 },
  registroExercisePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#123C5D',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(250,111,42,0.35)',
  },
  registroExercisePillSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#4CAF50',
    borderWidth: 2,
  },
  registroExercisePillText: { color: '#FA6F2A', fontSize: 14, fontWeight: 'bold', maxWidth: 120 },
  registroExercisePillTextSelected: { color: '#061E31' },
  editToggleButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 6,
    borderWidth: 1,
    borderColor: 'rgba(250,111,42,0.35)'
  },
  editToggleButtonActive: {
    backgroundColor: '#FA6F2A',
    borderColor: '#FA6F2A',
  },
  selectedRegistroIdText: { color: '#E0F0FF', fontSize: 12, textAlign: 'right', opacity: 0.9 },
  registroDropdownItemText: { color: '#FA6F2A', fontSize: 14, fontWeight: 'bold' },
  inlineTimerPill: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 6,
  },
  inlineTimerText: {
    color: '#FA6F2A',
    fontWeight: 'bold',
    fontFamily: 'sans-serif',
    letterSpacing: 1,
    fontSize: 16,
  },
  iniciarFloatingContainer: {
    position: 'absolute',
    bottom: 80,
    left: 24,
    zIndex: 50,
  },
  menuFloatingContainer: {
    position: 'absolute',
    bottom: 80,
    right: 24,
    zIndex: 50,
  },
  topPillContainer: { width: '100%', alignItems: 'center', marginTop: 16 },
  topPill: { width: '80%', maxWidth: 420, height: 56, backgroundColor: '#96A2AD', borderRadius: 28, justifyContent: 'center', alignItems: 'center', position: 'relative', overflow: 'hidden' },
  // Mover el recuadro más blanco a la izquierda (sobre el nombre de la rutina)
  topPillBubble: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#C9D1D7', borderRadius: 28, width: '50%' },
  topPillBubbleLeft: { left: 0 },
  topPillBubbleRight: { right: 0 },
  topPillRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '86%' },
  topPillCol: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  topPillText: { color: '#FA6F2A', fontWeight: 'bold', fontSize: 22, lineHeight: 24, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 1 },
  extraFondoBox: { backgroundColor: '#123C5D', borderRadius: 28, flexGrow: 1, width: '92%', alignSelf: 'center', marginTop: 18, marginBottom: 0, minHeight: 120, alignItems: 'center', justifyContent: 'flex-start', padding: 18 },
  dataContainer: { backgroundColor: '#123C5D', borderRadius: 20, width: '92%', alignSelf: 'center', marginTop: 16, padding: 16 },
  sectionTitle: { color: '#FA6F2A', fontWeight: 'bold', fontSize: 16, marginBottom: 6 },
  itemText: { color: '#FFFFFF', fontSize: 14, marginVertical: 2 },
  errorText: { color: '#E57373', fontSize: 14, marginBottom: 6 },
  videoItem: { width: '100%', marginTop: 10, backgroundColor: '#0E2F4A', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: 'rgba(250,111,42,0.35)' },
  videoItemRaised: { position: 'relative', zIndex: 1000, elevation: 12 },
  videoBox: { width: '100%', aspectRatio: 16/9, backgroundColor: '#000', borderRadius: 10, overflow: 'hidden', marginTop: 6 },
  video: { width: '100%', height: '100%' },
  videoName: { color: '#FA6F2A', fontSize: 16, fontWeight: 'bold', textAlign: 'center' },
  descriptionText: { marginTop: 8, color: '#E0F0FF', fontSize: 13, textAlign: 'center' },
  errorsTitleText: { marginTop: 10, color: '#E53935', fontSize: 14, fontWeight: 'bold', textAlign: 'center' },
  errorsText: { marginTop: 4, color: '#E0F0FF', fontSize: 13, textAlign: 'center' },
  errorsList: { marginTop: 4, alignSelf: 'stretch', paddingHorizontal: 6 },
  metaText: { marginTop: 4, color: '#E0F0FF', fontSize: 12, textAlign: 'center', opacity: 0.95 },
  videoIdText: { marginTop: 8, color: '#E0F0FF', fontSize: 12, textAlign: 'center', opacity: 0.9 },
  coincideText: { marginTop: 2, color: '#4CAF50', fontSize: 12, textAlign: 'center', fontWeight: 'bold' },
  noCoincideText: { marginTop: 2, color: '#E53935', fontSize: 12, textAlign: 'center', fontWeight: 'bold' },
  fallasText: { marginTop: 4, color: '#E0F0FF', fontSize: 13, textAlign: 'center', opacity: 0.95 },
  registroStatsContainer: { marginTop: 10 },
  registroStatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#D9D9D9', borderRadius: 28, paddingVertical: 6, paddingHorizontal: 18, marginBottom: 8 },
  registroStatRowTwo: { flexDirection: 'row', width: '100%', justifyContent: 'space-between' },
  registroStatRowHalf: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#D9D9D9', borderRadius: 28, paddingVertical: 6, paddingHorizontal: 18 },
  registroStatLabel: { color: '#061E31', fontSize: 18, fontWeight: 'bold' },
  registroStatValue: { color: '#061E31', fontSize: 18, fontWeight: 'bold' },
  registroStatInput: { color: '#061E31', fontSize: 18, fontWeight: 'bold', textAlign: 'right', minWidth: 70 },
  // Static version (non-editable) matching screenshot
  registroStatRowStatic: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#D9D9D9', borderRadius: 28, paddingVertical: 10, paddingHorizontal: 24, marginBottom: 10 },
  registroStatRowTwoStatic: { flexDirection: 'row', width: '100%', justifyContent: 'space-between', marginTop: 4 },
  registroStatRowHalfStatic: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#D9D9D9', borderRadius: 28, paddingVertical: 10, paddingHorizontal: 24 },
  registroStatLabelStatic: { color: '#061E31', fontSize: 22, fontWeight: 'bold' },
  registroStatValueStatic: { color: '#061E31', fontSize: 22, fontWeight: 'bold', textAlign: 'right', minWidth: 60 },
  registroDumpContainer: { marginTop: 12, width: '100%' },
  registroDumpBox: { backgroundColor: '#0E2F4A', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(250,111,42,0.35)' },
  registroDumpText: { color: '#E0F0FF', fontSize: 13, marginBottom: 4 },
  // Dropdown de equipo (paridad con Ejercicios)
  equipContainer: { width: '100%', marginTop: 10, alignItems: 'flex-end', position: 'relative', zIndex: 10 },
  equipBar: { flexDirection: 'row', alignItems: 'center', width: 160, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: '#E0E0E0', paddingHorizontal: 10, height: 36 },
  equipSelectedText: { color: '#061E31', fontSize: 14, fontWeight: '700' },
  equipOptions: { width: 160, position: 'absolute', top: 44, right: 0, zIndex: 100, elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 6 },
  equipOptionRow: { width: '100%', paddingVertical: 9, paddingHorizontal: 12, backgroundColor: '#FFFFFF', borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E0E0E0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  equipOptionText: { fontSize: 14, color: '#061E31', fontWeight: '700' },
  routineBox: { backgroundColor: '#D9D9D9', borderRadius: 16, padding: 16, width: '100%' },
  routineNameTitle: { color: '#FA6F2A', fontSize: 30, fontWeight: 'bold', fontFamily: 'sans-serif', letterSpacing: 1, textAlign: 'left', flex: 1, marginLeft: 12 },
  innerWhiteBox: { backgroundColor: '#fff', borderRadius: 16, width: 56, height: 44, marginRight: 8, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 2 },
  innerWhiteBoxText: { color: '#FA6F2A', fontSize: 30, fontWeight: 'bold', fontFamily: 'sans-serif', letterSpacing: 1, textAlign: 'center' },
  routinePlaceholder: { color: '#FFFFFF', fontSize: 14, opacity: 0.9, textAlign: 'center' },
  modalOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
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
  modalTitle: { fontSize: 24, fontWeight: 'bold', marginBottom: 12, color: '#FA6F2A' },
  modalText: { fontSize: 16, color: '#333', marginBottom: 24, textAlign: 'center' },
  closeButton: { backgroundColor: '#FA6F2A', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 24, alignItems: 'center', marginTop: 16 },
  closeButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  cardioSpacer: { width: '100%', height: 140, alignItems: 'center', justifyContent: 'center' },
  menuOptionsContainer: { width: '100%', marginTop: 12, marginBottom: 12 },
  menuOption: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F5F5', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 18, marginBottom: 10, elevation: 2 },
  menuOptionText: { fontSize: 18, color: '#061E31', fontWeight: 'bold' },
  overlayBox: { width: '100%', aspectRatio: 16/9, backgroundColor: '#000', borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  overlayText: { color: '#fff', fontSize: 14, fontWeight: '700' },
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
});
