import React, { useState, useEffect } from "react";
import { RobotState } from "./Robot";
import ErrorNotification from "./ErrorNotification";
import LogicCalculation from "./LogicCalculation";
import { Language, WORDS } from "../language";
import { loadSetting, saveSetting } from "../settings";
import { loadVoice, sayWords } from "../voice";

export default function ChatCalculator() {
  const [robotState, setRobotState] = useState<RobotState>('idle');
  const [language, setLanguage] = useState<Language>(() => (loadSetting('language') === 'en' ? 'en' : 'hi'));
  const t = WORDS[language];
  const [isSoundOn, setIsSoundOn] = useState(() => loadSetting('sound') !== 'off');
  const [isAutoSpeakOn, setIsAutoSpeakOn] = useState(() => loadSetting('speak-answers') !== 'off');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  // Custom Notification State
  const [showNotification, setShowNotification] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');

  // Lets the phone's screen reader use the right voice.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const switchLanguage = () => {
    const next = language === 'hi' ? 'en' : 'hi';
    setLanguage(next);
    saveSetting('language', next);
  };

  const switchSound = () => {
    const next = !isSoundOn;
    setIsSoundOn(next);
    saveSetting('sound', next ? 'on' : 'off');
    playRetroSound('confirm', next);
  };

  const switchAutoSpeak = () => {
    const next = !isAutoSpeakOn;
    setIsAutoSpeakOn(next);
    saveSetting('speak-answers', next ? 'on' : 'off');
    playRetroSound('confirm');
  };

  // Monitor online/offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const triggerHaptic = async (intensity: 'light' | 'medium' | 'heavy' = 'light') => {
    try {
      if ('vibrate' in navigator) {
        const duration = intensity === 'light' ? 50 : intensity === 'medium' ? 100 : 200;
        navigator.vibrate(duration);
      }
    } catch (error) {
      // Haptics not supported
    }
  };

  const showCustomNotification = (message: string) => {
    setNotificationMessage(message);
    setShowNotification(true);
    playRetroSound('error');
    triggerHaptic('medium');
  };

  const audioContextRef = React.useRef<AudioContext | null>(null);

  const getAudio = (): AudioContext => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const audioContext = audioContextRef.current;
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
    return audioContext;
  };

  // --- The robot speaks ---

  // Have the voice ready before the first answer.
  useEffect(() => {
    loadVoice(language).catch(() => {}); // tried again, and reported, when it is needed
  }, [language]);

  const stopSpeechRef = React.useRef(() => {});

  const stopSpeaking = () => {
    stopSpeechRef.current();
    stopSpeechRef.current = () => {};
    setIsSpeaking(false);
  };

  const speak = async (words: string[], isAsked: boolean) => {
    stopSpeaking();
    let isStopped = false;
    stopSpeechRef.current = () => {
      isStopped = true;
    };
    setIsSpeaking(true);
    try {
      const voice = await loadVoice(language);
      if (isStopped) return;
      const { seconds, stop } = sayWords(getAudio(), voice, words);
      const timer = setTimeout(stopSpeaking, seconds * 1000);
      stopSpeechRef.current = () => {
        clearTimeout(timer);
        stop();
      };
      triggerRobotAnimation('speaking', seconds * 1000);
    } catch {
      if (isStopped) return;
      stopSpeaking();
      if (isAsked) showCustomNotification(t.cannotSpeak);
    }
  };

  // Quiet as soon as the app is not in front of the user.
  useEffect(() => {
    const hush = () => {
      if (document.hidden) stopSpeaking();
    };
    document.addEventListener('visibilitychange', hush);
    return () => document.removeEventListener('visibilitychange', hush);
  }, []);

  const playRetroSound = (type: 'beep' | 'confirm' | 'success' | 'select' | 'error' | 'swoosh' | 'digital' | 'laser' | 'coin' | 'reset', isOn = isSoundOn) => {
    if (!isOn) return;
    try {
      const audioContext = getAudio();

      const playFreq = (freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.15) => {
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioContext.currentTime);
        gain.gain.setValueAtTime(gainVal, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
        osc.connect(gain);
        gain.connect(audioContext.destination);
        osc.start();
        osc.stop(audioContext.currentTime + duration);
      };

      switch(type) {
        case 'beep':
          playFreq(880, 0.1, 'sine', 0.2);
          break;
        case 'confirm':
          [440, 554, 659, 880].forEach((f, i) => {
            setTimeout(() => playFreq(f, 0.3, 'sine', 0.1), i * 60);
          });
          break;
        case 'success':
          [523, 659, 784, 1047].forEach((f, i) => {
            setTimeout(() => playFreq(f, 0.5, 'triangle', 0.15), i * 100);
          });
          break;
        case 'select':
          playFreq(1200, 0.08, 'sine', 0.1);
          break;
        case 'error':
          playFreq(150, 0.2, 'sawtooth', 0.2);
          break;
        case 'swoosh':
          const sOsc = audioContext.createOscillator();
          const sGain = audioContext.createGain();
          sOsc.frequency.setValueAtTime(1500, audioContext.currentTime);
          sOsc.frequency.exponentialRampToValueAtTime(300, audioContext.currentTime + 0.2);
          sGain.gain.setValueAtTime(0.1, audioContext.currentTime);
          sGain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
          sOsc.connect(sGain);
          sGain.connect(audioContext.destination);
          sOsc.start();
          sOsc.stop(audioContext.currentTime + 0.2);
          break;
        case 'digital':
          [800, 400, 800].forEach((f, i) => {
            setTimeout(() => playFreq(f, 0.1, 'square', 0.1), i * 50);
          });
          break;
        case 'laser':
          const lOsc = audioContext.createOscillator();
          const lGain = audioContext.createGain();
          lOsc.type = 'sawtooth';
          lOsc.frequency.setValueAtTime(2000, audioContext.currentTime);
          lOsc.frequency.exponentialRampToValueAtTime(100, audioContext.currentTime + 0.3);
          lGain.gain.setValueAtTime(0.1, audioContext.currentTime);
          lGain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
          lOsc.connect(lGain);
          lGain.connect(audioContext.destination);
          lOsc.start();
          lOsc.stop(audioContext.currentTime + 0.3);
          break;
        case 'coin':
          [880, 1108].forEach((f, i) => {
            setTimeout(() => playFreq(f, 0.25, 'sine', 0.15), i * 50);
          });
          break;
        case 'reset':
          const rOsc = audioContext.createOscillator();
          const rGain = audioContext.createGain();
          rOsc.type = 'square';
          rOsc.frequency.setValueAtTime(1000, audioContext.currentTime);
          rOsc.frequency.linearRampToValueAtTime(200, audioContext.currentTime + 0.25);
          rGain.gain.setValueAtTime(0.15, audioContext.currentTime);
          rGain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.25);
          rOsc.connect(rGain);
          rGain.connect(audioContext.destination);
          rOsc.start();
          rOsc.stop(audioContext.currentTime + 0.25);
          break;
      }
    } catch (error) {
      console.log('Audio Context failed', error);
    }
  };

  const robotTimerRef = React.useRef(0);

  const triggerRobotAnimation = (animation: RobotState, forMs?: number) => {
    // Only the latest animation runs; without this an earlier one's timer would
    // cut the new one short.
    clearTimeout(robotTimerRef.current);
    setRobotState('idle');
    robotTimerRef.current = window.setTimeout(() => {
      setRobotState(animation);
      let duration = 3000;
      if (animation === 'confirm-rate') duration = 1600;
      else if (animation === 'excited') duration = 4500;
      else if (animation === 'glitching') duration = 800;
      else if (animation === 'nodding') duration = 1500;
      else if (animation === 'teleporting') duration = 1200;
      else if (animation === 'processing') duration = 2000;
      else if (animation === 'thinking') duration = 2500;
      else if (animation === 'scanning') duration = 2000;
      else if (animation === 'amazed') duration = 2000;
      else if (animation === 'dancing') duration = 4200;
      else if (animation === 'celebrating') duration = 1000;
      else if (animation === 'wave') duration = 3600;
      else if (animation === 'weight-mode') duration = 1600;
      else if (animation === 'volume-mode') duration = 1600;
      
      robotTimerRef.current = window.setTimeout(() => setRobotState('idle'), forMs ?? duration);
    }, 50);
  };

  // Robot waves hello when the app opens.
  useEffect(() => {
    triggerRobotAnimation('wave');
  }, []);

  return (
    <div className="h-screen bg-bg-dark">
      <div className="h-full max-w-[600px] mx-auto flex flex-col text-white relative overflow-x-hidden overflow-y-auto">
        <LogicCalculation
          t={t}
          language={language}
          onSwitchLanguage={switchLanguage}
          isSoundOn={isSoundOn}
          onSwitchSound={switchSound}
          isAutoSpeakOn={isAutoSpeakOn}
          onSwitchAutoSpeak={switchAutoSpeak}
          isSpeaking={isSpeaking}
          speak={speak}
          stopSpeaking={stopSpeaking}
          robotState={robotState === 'speaking' && !isSpeaking ? 'idle' : robotState}
          isOnline={isOnline}
          playRetroSound={playRetroSound}
          triggerHaptic={triggerHaptic}
          triggerRobotAnimation={triggerRobotAnimation}
          showCustomNotification={showCustomNotification}
        />
      </div>

      {showNotification && (
        <ErrorNotification
          title={t.problem}
          message={notificationMessage}
          closeLabel={t.ok}
          onClose={() => setShowNotification(false)}
        />
      )}
    </div>
  );
}
