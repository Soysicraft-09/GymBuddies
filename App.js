import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, Image, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect } from 'react';
import PantallaNueva from './PantallaNueva';
import Registro from './Registro';
import Home from './Home';
import Rutinas from './Rutinas';
import DataRutinas from './DataRutinas';
import Ejercicios from './Ejercicios';
import Comida from './Comida';
import Logros from './Logros';
import Social from './Social';
import RegistroRtutinas from './RegistroRtutinas';
import RutinasVista from './RutinasVista';

const Stack = createNativeStackNavigator();

function SplashScreen({ navigation }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      navigation.replace('PantallaNueva');
    }, 5000);
    return () => clearTimeout(timer);
  }, [navigation]);
  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Image source={require('./assets/FueguitoFuertote.png')} style={styles.image} />
      <Text style={styles.title}>GymBuddies</Text>
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Splash" component={SplashScreen} />
          <Stack.Screen name="PantallaNueva" component={PantallaNueva} />
          <Stack.Screen name="Registro" component={Registro} />
          <Stack.Screen name="Home" component={Home} />
          <Stack.Screen name="Rutinas" component={Rutinas} />
          <Stack.Screen name="RutinasVista" component={RutinasVista} />
          <Stack.Screen name="DataRutinas" component={DataRutinas} />
          <Stack.Screen name="Ejercicios" component={Ejercicios} />
          <Stack.Screen name="Comida" component={Comida} />
          <Stack.Screen name="Logros" component={Logros} />
          <Stack.Screen name="Social" component={Social} />
          <Stack.Screen name="RegistroRtutinas" component={RegistroRtutinas} />
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#061E31',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 200,
    height: 200,
    resizeMode: 'contain',
    marginBottom: 10,
  },
  title: {
    fontSize: 50,
    fontWeight: 'bold',
    color: '#FA6F2A',
    marginTop: 20,
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
});
