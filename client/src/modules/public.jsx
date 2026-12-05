import Home from '../pages/public/Home.jsx';
import About from '../pages/public/About.jsx';
import ShuttleTimetable from '../pages/public/ShuttleTimetable.jsx';
import Announcements from '../pages/public/Announcements.jsx';
import PassengerFeedback from '../pages/public/PassengerFeedback.jsx';
import Contact from '../pages/public/Contact.jsx';

export const publicRoutes = [
  { index: true, element: <Home /> },
  { path: 'about', element: <About />, nav: { key: 'about', order: 10 } },
  { path: 'shuttle', element: <ShuttleTimetable />, nav: { key: 'shuttle', order: 20 } },
  { path: 'news', element: <Announcements />, nav: { key: 'news', order: 30 } },
  { path: 'feedback', element: <PassengerFeedback />, nav: { key: 'feedback', order: 40 } },
  { path: 'contact', element: <Contact />, nav: { key: 'contact', order: 50 } },
];