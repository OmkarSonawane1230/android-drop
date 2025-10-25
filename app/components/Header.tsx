'use client';

import { useState } from 'react';
import { useTheme } from './ThemeProvider';
import styles from './Header.module.css';

interface HeaderProps {
  deviceName: string;
  onDeviceNameChange: (name: string) => void;
}

export default function Header({ deviceName, onDeviceNameChange }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const [isEditing, setIsEditing] = useState(false);
  const [tempName, setTempName] = useState(deviceName);

  const handleNameSubmit = () => {
    if (tempName.trim()) {
      onDeviceNameChange(tempName.trim());
    }
    setIsEditing(false);
  };

  return (
    <header className={styles.header}>
      <div className={styles.container}>
        <div className={styles.brand}>
          {isEditing ? (
            <input
              type="text"
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              onBlur={handleNameSubmit}
              onKeyDown={(e) => e.key === 'Enter' && handleNameSubmit()}
              autoFocus
              className={styles.nameInput}
              data-testid="input-device-name"
              placeholder="Device Name"
            />
          ) : (
            <div className={styles.nameDisplay}>
              <h1 className={styles.deviceName} onClick={() => setIsEditing(true)} data-testid="text-device-name">
                {deviceName}
              </h1>
              <button 
                className={styles.editButton}
                onClick={() => setIsEditing(true)}
                aria-label="Edit device name"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>
            </div>
          )}
        </div>
        
        <div className={styles.actions}>
          <button 
            className={styles.iconButton} 
            onClick={toggleTheme}
            title={theme === 'dark' ? "Switch to light mode" : "Switch to dark mode"}
            data-testid="button-theme-toggle"
          >
            <div className={styles.iconButtonContent}>
              {theme === 'dark' ? (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4"/>
                  <path d="M12 2v2"/>
                  <path d="M12 20v2"/>
                  <path d="m4.93 4.93 1.41 1.41"/>
                  <path d="m17.66 17.66 1.41 1.41"/>
                  <path d="M2 12h2"/>
                  <path d="M20 12h2"/>
                  <path d="m6.34 17.66-1.41 1.41"/>
                  <path d="m19.07 4.93-1.41 1.41"/>
                </svg>
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
                </svg>
              )}
            </div>
          </button>
        </div>
      </div>
    </header>
  );
}
