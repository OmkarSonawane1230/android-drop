import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyAlSfqajZRnb_lR8zhNoxI9CMgqvJsxdn0",
  authDomain: "android-drop-dcce2.firebaseapp.com",
  projectId: "android-drop-dcce2",
  storageBucket: "android-drop-dcce2.firebasestorage.app",
  messagingSenderId: "372460160873",
  appId: "1:372460160873:web:5445d7ceed84d8b8ce9ff8",
  measurementId: "G-JEXH5E9EEG"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
