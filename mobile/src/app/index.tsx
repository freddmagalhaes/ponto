import AppLock from '../features/ponto/AppLock';
import PontoScreen from '../features/ponto/PontoScreen';

export default function Index() {
  return <AppLock>{props => <PontoScreen {...props} />}</AppLock>;
}
