import { registerGlobals } from '@livekit/react-native';
import 'react-native-url-polyfill/auto';
import './src/shared/security/cryptoPolyfill';
import { registerRootComponent } from 'expo';

import App from './src/App';

registerGlobals();
registerRootComponent(App);
