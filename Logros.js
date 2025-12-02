import React from 'react';
import { View, Text, SafeAreaView, StyleSheet, Platform, Pressable, Image, TextInput, Alert, Vibration, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';
import { Asset } from 'expo-asset';
import { Picker } from '@react-native-picker/picker';
import { Keyboard } from 'react-native';

export default function Logros({ navigation }) {
  const iconSize = Platform.OS === 'android' ? 18 : 22;

  // Backend base URL (override) & endpoint
  const DEFAULT_OVERRIDE = 'https://patent-hanging-consultancy-cult.trycloudflare.com';
  const LOGROS_ENDPOINT = DEFAULT_OVERRIDE + '/logros';

  // Static fallback shown if all endpoints 404 (so user sees contenido)
  const FALLBACK_LOGROS = [
    { nombre: 'Primeros pasos', descripcion: 'Se obtiene cuando el usuario completa su primer día de entrenamiento.' },
    { nombre: 'Primer tramo', descripcion: 'Se obtiene cuando el usuario alcanza por primera vez una racha de 5 días.' },
    { nombre: 'Dígitos dobles', descripcion: 'Se obtiene cuando el usuario alcanza por primera vez una racha de 10 días.' },
    { nombre: 'Nace el hábito', descripcion: 'Se obtiene cuando el usuario alcanza una racha de 21 días.' },
    { nombre: 'Un mes maestro', descripcion: 'Se obtiene cuando el usuario alcanza una racha de 30 días.' }
  ];

  const [showMenu, setShowMenu] = React.useState(false);
  const [showNotifications, setShowNotifications] = React.useState(false);
  const [showConfig, setShowConfig] = React.useState(false);
  const [showRun, setShowRun] = React.useState(false);
  const [showMeditation, setShowMeditation] = React.useState(false);
  const [showDumbbell, setShowDumbbell] = React.useState(false);
  const [kg, setKg] = React.useState('');
  const [lbs, setLbs] = React.useState('');
  const streak = 10;

  // Logros state
  const [logros, setLogros] = React.useState([]);
  const [logrosLoading, setLogrosLoading] = React.useState(true);
  const [logrosError, setLogrosError] = React.useState(null); // maintained but not shown
  const [candidateStatuses, setCandidateStatuses] = React.useState([]); // legado para debug inicial
  const [usedEndpoint, setUsedEndpoint] = React.useState('/logros');

  // Visual-only simulation: mark some achievements as completed for design preview
  const decorateLogrosForDesign = React.useCallback((items) => {
    // Deterministic visual demo: first 3 (or fewer) completed, rest pending.
    return items.map((it, idx) => ({
      ...it,
      _simCompleted: idx < 3 // mark first three as completed for clarity
    }));
  }, []);

  const fetchLogros = React.useCallback(async () => {
    setLogrosLoading(true);
    setLogrosError(null);
    try {
      const res = await fetch(LOGROS_ENDPOINT);
      if (!res.ok) {
        // Decorate fallback so some achievements appear completed visually
        setLogros(decorateLogrosForDesign(FALLBACK_LOGROS));
        setLogrosError('404 en /logros (fallback local).');
      } else {
        const data = await res.json();
        let arr;
        if (Array.isArray(data)) arr = data;
        else if (data && typeof data === 'object' && Array.isArray(data.items)) arr = data.items;
        else arr = [data];
        setLogros(decorateLogrosForDesign(arr));
        setUsedEndpoint('/logros');
      }
    } catch (e) {
      // Network error fallback also decorated
      setLogros(decorateLogrosForDesign(FALLBACK_LOGROS));
      setLogrosError('Error de red en /logros: ' + (e.message || String(e)) + ' (fallback).');
    } finally {
      setLogrosLoading(false);
    }
  }, [LOGROS_ENDPOINT]);

  React.useEffect(() => { fetchLogros(); }, [fetchLogros]);

  const formatValue = (v) => {
    if (v === null || v === undefined) return '—';
    if (typeof v === 'object') {
      try { return JSON.stringify(v); } catch { return '[obj]'; }
    }
    return String(v);
  };

  // Conversor
  const handleKgChange = (value) => {
    setKg(value);
    const num = parseFloat(value);
    if (!isNaN(num)) { setLbs((num * 2.20462).toFixed(2)); } else { setLbs(''); }
  };
  const handleLbsChange = (value) => {
    setLbs(value);
    const num = parseFloat(value);
    if (!isNaN(num)) { setKg((num / 2.20462).toFixed(2)); } else { setKg(''); }
  };

  // Cardio/Descanso state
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
    if (Platform.OS === 'android') { Vibration.vibrate([0, 800, 200], true); vibrationIntervalRef.current = 'android-loop'; }
    else { vibrationIntervalRef.current = setInterval(() => { Vibration.vibrate(700); }, 1000); }
  };
  const stopVibrationLoop = () => {
    if (!vibrationIntervalRef.current) return;
    if (Platform.OS === 'android') { Vibration.cancel(); } else { clearInterval(vibrationIntervalRef.current); }
    vibrationIntervalRef.current = null;
  };

  React.useEffect(() => { (async () => { try { await Asset.loadAsync([require('./assets/alarm.mp3')]); } catch {} })(); }, []);
  React.useEffect(() => {
    let interval = null;
    if (showRun && timerRunning) { interval = setInterval(() => setTimerElapsed((p) => p + 1), 1000); } else if (!timerRunning) { clearInterval(interval); }
    return () => clearInterval(interval);
  }, [timerRunning, showRun]);
  React.useEffect(() => {
    let interval = null;
    if (showMeditation && medRunning) { interval = setInterval(() => setMedElapsed((p) => p + 1), 1000); } else if (!medRunning) { clearInterval(interval); }
    return () => clearInterval(interval);
  }, [medRunning, showMeditation]);

  React.useEffect(() => {
    if (timerRunning && totalSelectedSeconds > 0 && timerElapsed === totalSelectedSeconds && !alarmPlayed) {
      playAlarm(); setAlarmPlayed(true);
      Alert.alert('¡Tiempo cumplido!', 'El temporizador ha llegado al tiempo seleccionado.');
    }
  }, [timerElapsed, totalSelectedSeconds, timerRunning, alarmPlayed]);
  React.useEffect(() => {
    if (medRunning && medTotalSelectedSeconds > 0 && medElapsed === medTotalSelectedSeconds && !medAlarmPlayed) {
      playAlarm(); setMedAlarmPlayed(true);
      Alert.alert('¡Tiempo cumplido!', 'El temporizador de descanso ha llegado al tiempo seleccionado.');
    }
  }, [medElapsed, medTotalSelectedSeconds, medRunning, medAlarmPlayed]);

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
      try { await alarmRef.current.playAsync(); } catch (playErr) { Alert.alert('Error al reproducir', `Se cargó el audio pero no se pudo iniciar la reproducción. Detalle: ${String(playErr && playErr.message || playErr)}`); }
      startVibrationLoop();
    } catch (e) {
      const msg = (e && e.message) ? e.message : String(e);
      Alert.alert('Audio no disponible', `No se pudo reproducir assets/alarm.mp3. Detalle: ${msg}`);
      startVibrationLoop();
    }
  };
  const stopAlarm = async () => { try { if (alarmRef.current) { await alarmRef.current.stopAsync(); await alarmRef.current.unloadAsync(); alarmRef.current = null; } stopVibrationLoop(); } catch {} };

  const saveLockedTime = async (minutes, seconds) => { try { await AsyncStorage.setItem(CARDIO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds })); } catch {} };
  const saveDescansoLockedTime = async (minutes, seconds) => { try { await AsyncStorage.setItem(DESCANSO_LAST_LOCKED_TIME_KEY, JSON.stringify({ minutes, seconds })); } catch {} };
  const handleOpenRun = async () => {
    try {
      const saved = await AsyncStorage.getItem(CARDIO_LAST_LOCKED_TIME_KEY);
      if (saved) { const { minutes, seconds } = JSON.parse(saved); if (Number.isInteger(minutes) && Number.isInteger(seconds)) { setTimerMinutes(minutes); setTimerSeconds(seconds); } else { setTimerMinutes(0); setTimerSeconds(0); } }
      else { setTimerMinutes(0); setTimerSeconds(0); }
    } catch { setTimerMinutes(0); setTimerSeconds(0); }
    setTimerRunning(false); setTimerElapsed(0); setAlarmPlayed(false); setPickersLocked(true); setShowRun(true);
  };
  const handleOpenMeditation = async () => {
    try {
      const saved = await AsyncStorage.getItem(DESCANSO_LAST_LOCKED_TIME_KEY);
      if (saved) { const { minutes, seconds } = JSON.parse(saved); if (Number.isInteger(minutes) && Number.isInteger(seconds)) { setMedMinutes(minutes); setMedSeconds(seconds); } else { setMedMinutes(0); setMedSeconds(0); } }
      else { setMedMinutes(0); setMedSeconds(0); }
    } catch { setMedMinutes(0); setMedSeconds(0); }
    setMedRunning(false); setMedElapsed(0); setMedAlarmPlayed(false); setMedPickersLocked(true); setShowMeditation(true);
  };
  const handleStartTimer = () => { setTimerRunning(true); setAlarmPlayed(false); setTimerElapsed(0); prepareAlarmSound(); };
  const handleCloseRun = async () => { if (pickersLocked) { await saveLockedTime(timerMinutes, timerSeconds); } setShowRun(false); setTimerRunning(false); setTimerElapsed(0); setAlarmPlayed(false); stopAlarm(); };

  const handleLogout = async () => {
    try { await AsyncStorage.removeItem('usuario'); await AsyncStorage.removeItem('contraseña'); } catch {}
    if (typeof navigation !== 'undefined') { navigation.reset({ index: 0, routes: [{ name: 'PantallaNueva' }] }); }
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
          <Text style={styles.menuTitle}>Logros</Text>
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

        <View style={styles.body}>
          <ScrollView style={{width:'100%'}} contentContainerStyle={{alignItems:'center', paddingBottom: 48}}>
            {/* Eliminado recuadro descriptivo */}
            <View style={styles.logrosList}>
              {logrosLoading && (<Text style={styles.loadingText}>Cargando logros...</Text>)}
              {!logrosLoading && logros.length === 0 && (
                <Text style={styles.emptyText}>No hay logros.</Text>
              )}
              {!logrosLoading && logros.map((lg) => {
                const key = lg._id || lg.id || lg.nombre || Math.random().toString(36).slice(2);
                const achieved = !!lg._simCompleted; // simulated flag for design
                return (
                  <View key={key} style={[styles.logroCard, achieved ? styles.cardAchieved : styles.cardPending]}>
                    {lg.nombre && (
                      <Text style={[styles.logroNombre, achieved ? styles.textAchieved : styles.textPending]}>
                        {formatValue(lg.nombre)}
                      </Text>
                    )}
                    {lg.descripcion && (
                      <Text style={[styles.logroDescripcion, achieved ? styles.textAchievedSecondary : styles.textPendingSecondary]}>
                        {formatValue(lg.descripcion)}
                      </Text>
                    )}
                    <View style={[styles.statusRow]}>
                      <View style={[styles.badge, achieved ? styles.badgeAchieved : styles.badgePending]}>
                        <Text style={[styles.badgeText, achieved ? styles.badgeTextAchieved : styles.badgeTextPending]}>
                          {achieved ? 'Completado' : 'Pendiente'}
                        </Text>
                      </View>
                      {achieved && (
                        <MaterialCommunityIcons name="check-circle" size={22} color="#4CAF50" style={{marginLeft:8}} />
                      )}
                      {!achieved && (
                        <MaterialCommunityIcons name="progress-clock" size={22} color="#9FAEC0" style={{marginLeft:8}} />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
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
                    {[...Array(60).keys()].map((s)=>(<Picker.Item key={s} label={s.toString().padStart(2,'0')} value={s.toString()} />))}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#061E31' },
  safeTop: { backgroundColor: '#061E31', paddingTop: Platform.OS === 'android' ? 0 : 0 },
  container: { flex: 1, backgroundColor: '#0E2F4A' },
  menuBar: { width: '100%', height: 48, backgroundColor: '#061E31', justifyContent: 'center', alignItems: 'center' },
  menuIconContainer: { alignItems: 'center', justifyContent: 'flex-start', position: 'absolute', left: 16, top: -8, height: '100%' },
  menuIcon: { width: 38, height: 38, resizeMode: 'contain', marginTop: 0, marginBottom: -4 },
  streakNumber: { color: '#FA6F2A', fontWeight: 'bold', fontSize: 18, marginTop: 0, marginBottom: 0 },
  menuTitle: { color: '#FA6F2A', fontSize: 30, fontWeight: 'bold', fontFamily: 'sans-serif', letterSpacing: 1, position: 'absolute', left: 60, top: 5 },
  menuIconsRight: { flexDirection: 'row', alignItems: 'center', position: 'absolute', right: 0, top: 0, height: '100%' },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  iconCircleTranslucent: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(220,220,220,0.35)', alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  menuFloatingContainer: { position: 'absolute', bottom: 80, right: 24, zIndex: 50 },
  body: { flex: 1, alignItems: 'center', paddingVertical: 18 },
  // card removido
  logrosList: { width:'92%', marginTop:16 },
  loadingText: { color:'#FA6F2A', textAlign:'center', marginVertical:12 },
  errorText: { color:'#FF5252', textAlign:'center', marginVertical:12, fontWeight:'bold' },
  emptyText: { color:'#ffffff', textAlign:'center', marginVertical:12 },
  logroCard: { backgroundColor:'#123C5D', padding:14, borderRadius:12, marginBottom:12 },
  logroNombre: { color:'#FA6F2A', fontSize:20, fontWeight:'bold', marginBottom:6, letterSpacing:0.5 },
  logroDescripcion: { color:'#000000', fontSize:14, lineHeight:18 },
  // Visual states
  cardAchieved: { backgroundColor:'#FFFFFF', borderWidth:2, borderColor:'#4CAF50' },
  cardPending: { backgroundColor:'#0F2B44', opacity:0.85, borderWidth:2, borderColor:'#294357' },
  textAchieved: { color:'#061E31' },
  textPending: { color:'#9FAEC0' },
  textAchievedSecondary: { color:'#061E31' },
  textPendingSecondary: { color:'#B5C3D6' },
  badge: { position:'absolute', top:10, right:10, paddingVertical:4, paddingHorizontal:8, borderRadius:12 },
  badgeAchieved: { backgroundColor:'#E8F5E9', borderWidth:1, borderColor:'#4CAF50' },
  badgePending: { backgroundColor:'#223A52', borderWidth:1, borderColor:'#294357' },
  badgeText: { fontSize:12, fontWeight:'bold' },
  badgeTextAchieved: { color:'#2E7D32' },
  badgeTextPending: { color:'#9FAEC0' },
  statusRow: { flexDirection:'row', alignItems:'center', marginTop:10 },
  modalOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  modalBox: { backgroundColor: '#fff', borderRadius: 16, padding: 32, alignItems: 'center', width: '80%', elevation: 10 },
  modalTitle: { fontSize: 24, fontWeight: 'bold', marginBottom: 12, color: '#FA6F2A' },
  modalText: { fontSize: 16, color: '#333', marginBottom: 24, textAlign: 'center' },
  closeButton: { backgroundColor: '#FA6F2A', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 24, alignItems: 'center' },
  closeButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  menuOptionsContainer: { width: '100%', marginTop: 12, marginBottom: 12 },
  menuOption: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F5F5', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 18, marginBottom: 10, elevation: 2 },
  menuOptionText: { fontSize: 18, color: '#061E31', fontWeight: 'bold' },
  cardioSpacer: { width: '100%', height: 160, alignItems: 'center', justifyContent: 'center' },
});
