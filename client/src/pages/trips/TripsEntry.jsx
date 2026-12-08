import { useAuth } from '../../context/AuthContext.jsx';
import Trips from './Trips.jsx';
import MyTrips from '../driver/MyTrips.jsx';

export default function TripsEntry() {
  const { user } = useAuth();
  return user.role === 'driver' ? <MyTrips /> : <Trips />;
}