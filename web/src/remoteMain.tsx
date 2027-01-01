// The phone's page. The laptop hands it over, so the phone needs no songs, login, or internet.
import { createRoot } from 'react-dom/client';
import { RemoteScreen } from './RemoteScreen.tsx';
import './style.css';

document.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone pinch zoom
createRoot(document.getElementById('root')!).render(<RemoteScreen />);
