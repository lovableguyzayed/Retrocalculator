import React, { useEffect, useRef, useState } from "react";
import NumberPad from "./NumberPad";
import Robot, { RobotAct } from "./Robot";
import type { RobotState } from "../robotActs";
import RobotGame from "./RobotGame";
import RobotRoom from "./RobotRoom";
import SavedRates from "./SavedRates";
import Sheet from "./Sheet";
import { Category, UNITS, Unit, appendKey, categoryOf, costOf, formatGoods, formatMoney, goodsFor, spokenGoods } from "../calc";
import { exitApp, useBackButton } from "../backButton";
import type { Language, Words } from "../language";
import { SavedRate, addRate, isSameRate, loadRates, rateKey, rateText, removeRate, updateRates } from "../savedRates";
import { sayCostOf, sayGoodsFor } from "../speech";

export type RetroSound = 'beep' | 'confirm' | 'success' | 'select' | 'error' | 'coin' | 'reset';

type Field = 'price' | 'quantity' | 'amount';
type Mode = 'money-to-goods' | 'goods-to-money';
type OpenSheet = 'rate-unit' | 'amount-unit' | 'name' | 'list' | 'about' | 'game' | 'room' | null;

interface LogicCalculationProps {
  t: Words;
  language: Language;
  onSwitchLanguage: () => void;
  isSoundOn: boolean;
  onSwitchSound: () => void;
  isAutoSpeakOn: boolean; // says each answer without being asked
  onSwitchAutoSpeak: () => void;
  isSpeaking: boolean;
  speak: (words: string[], isAsked: boolean) => void;
  stopSpeaking: () => void;
  robotAct: RobotAct;
  isOnline: boolean;
  playRetroSound: (type: RetroSound) => void;
  triggerHaptic: (intensity?: 'light' | 'medium' | 'heavy') => void;
  triggerRobotAnimation: (animation: RobotState) => void;
  showCustomNotification: (message: string) => void;
}

const BASE_UNIT: Record<Category, Unit> = { weight: 'kg', volume: 'l' };

// Shrinks a long number until all of it fits its box (the nearest FIT_BOX): a
// cut-off number would read as a different one.
const FIT_BOX: React.CSSProperties = { containerType: 'inline-size' };
const fitText = (text: string): React.CSSProperties => ({ fontSize: `min(1em, calc((100cqw - 6px) / ${text.length * 0.66}))` });

const toNumber = (text: string) => parseFloat(text) || 0;

const LogicCalculation: React.FC<LogicCalculationProps> = ({
  t,
  language,
  onSwitchLanguage,
  isSoundOn,
  onSwitchSound,
  isAutoSpeakOn,
  onSwitchAutoSpeak,
  isSpeaking,
  speak,
  stopSpeaking,
  robotAct,
  isOnline,
  playRetroSound,
  triggerHaptic,
  triggerRobotAnimation,
  showCustomNotification
}) => {
  const [savedRates, setSavedRates] = useState<SavedRate[]>([]);

  // The rate: ₹price for quantity unit
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<Unit>('kg');

  // What to work out with it
  const [mode, setMode] = useState<Mode>('money-to-goods');
  const [amount, setAmount] = useState('');
  const [amountUnit, setAmountUnit] = useState<Unit>('kg');

  // The keypad types into this box. A box that was just opened shows its old
  // number selected, and the first digit replaces it.
  const [activeField, setActiveField] = useState<Field>('price');
  const [replaceOnType, setReplaceOnType] = useState(false);

  const [openSheet, setOpenSheet] = useState<OpenSheet>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [justSaved, setJustSaved] = useState(''); // name of the item saved a moment ago
  const [isLeaving, setIsLeaving] = useState(false); // back was pressed once

  const category = categoryOf(unit);
  // The empty quantity box shows a "1", so empty means 1.
  const rate = { price: toNumber(price), quantity: quantity === '' ? 1 : toNumber(quantity), unit };
  const hasRate = rate.price > 0 && rate.quantity > 0;
  const currentRate: SavedRate = { name, category, price: String(rate.price), quantity: String(rate.quantity), unit };
  const currentText = rateText(currentRate, t.units);
  const isSaved = name !== '' && savedRates.some(r => rateKey(r) === rateKey(currentRate) && isSameRate(r, currentRate));
  const isUpdate = name !== '' && savedRates.some(r => rateKey(r) === rateKey(currentRate));

  // The answer is always worked out from what is on the screen, never stored,
  // so it cannot be left over from an earlier rate.
  const amountValue = toNumber(amount);
  let answer = '';
  let spoken = '';
  let speech: string[] = []; // the same answer as the words the robot says
  if (hasRate && amountValue > 0) {
    if (mode === 'money-to-goods') {
      const goods = goodsFor(amountValue, rate);
      answer = formatGoods(goods.value, goods.unit, t.units);
      spoken = spokenGoods(goods.value, goods.unit, t.units);
      speech = sayGoodsFor(amountValue, goods, language);
    } else {
      const cost = costOf(amountValue, amountUnit, rate);
      answer = formatMoney(cost);
      speech = sayCostOf({ value: amountValue, unit: amountUnit }, cost, language);
    }
  }

  useEffect(() => {
    loadRates()
      .then(setSavedRates)
      .catch(() => showCustomNotification(t.cannotOpenRates));
  }, []);

  // Closing takes two presses, so that a stray back swipe does not throw away
  // the calculation in front of a customer.
  useBackButton(() => {
    if (isLeaving) {
      exitApp();
    } else {
      setIsLeaving(true);
      triggerRobotAnimation('wave');
    }
  });

  useEffect(() => {
    if (!isLeaving) return;
    const timer = setTimeout(() => setIsLeaving(false), 3000);
    return () => clearTimeout(timer);
  }, [isLeaving]);

  // Remember a rate even if the user never names it.
  useEffect(() => {
    if (!hasRate || name) return;
    const timer = setTimeout(() => {
      updateRates(rates => (rates.some(r => r.name && isSameRate(r, currentRate)) ? rates : addRate(rates, currentRate)))
        .then(setSavedRates)
        .catch(() => {}); // already reported when the saved rates were opened
    }, 800);
    return () => clearTimeout(timer);
  }, [hasRate, name, currentRate.price, currentRate.quantity, unit]);

  // Once the user stops typing, the robot says the answer, or just reacts to it
  // if it should not speak. Each answer gets this once, and not under a panel.
  const calculation = answer && [mode, amountValue, amountUnit, currentRate.price, currentRate.quantity, unit].join(' ');
  const lastReaction = useRef('');
  useEffect(() => {
    if (!calculation) lastReaction.current = '';
    if (!calculation || openSheet || lastReaction.current === calculation) return;
    const isSpoken = isSoundOn && isAutoSpeakOn;
    const timer = setTimeout(() => {
      if (lastReaction.current === calculation) return; // heard already, with the button
      lastReaction.current = calculation;
      if (isSpoken && !document.hidden) speak(speech, false);
      else triggerRobotAnimation(mode === 'money-to-goods' ? 'excited' : 'celebrating');
    }, isSpoken ? 1000 : 700);
    return () => clearTimeout(timer);
  }, [calculation, language, openSheet, isSoundOn, isAutoSpeakOn]);

  // What is being said must never differ from what is on the screen.
  useEffect(() => stopSpeaking, [calculation, language, openSheet, isSoundOn]);

  const fields: Record<Field, [string, (value: string) => void]> = {
    price: [price, setPrice],
    quantity: [quantity, setQuantity],
    amount: [amount, setAmount]
  };

  const openField = (field: Field) => {
    setActiveField(field);
    setReplaceOnType(true);
    setJustSaved('');
  };

  const typeKey = (key: string) => {
    playRetroSound('beep');
    const [value, setValue] = fields[activeField];
    setValue(appendKey(replaceOnType ? '' : value, key));
    setReplaceOnType(false);
    setJustSaved('');
  };

  const deleteDigit = () => {
    playRetroSound('beep');
    const [value, setValue] = fields[activeField];
    setValue(value.slice(0, -1));
    setReplaceOnType(false);
    setJustSaved('');
  };

  const clearField = () => {
    playRetroSound('reset');
    triggerRobotAnimation('glitching');
    fields[activeField][1]('');
    setJustSaved('');
  };

  const goToNextField = () => {
    playRetroSound('confirm');
    openField(activeField === 'amount' ? 'price' : 'amount');
    triggerRobotAnimation('thinking');
  };

  const changeMode = (next: Mode) => {
    if (next === mode) return;
    playRetroSound('beep');
    triggerRobotAnimation('processing');
    setMode(next);
    setAmount(''); // ₹100 must not turn into 100 kg
    openField('amount');
  };

  // Everything that depends on kg versus litre changes together.
  const changeRateUnit = (next: Unit) => {
    const nextCategory = categoryOf(next);
    playRetroSound('select');
    setUnit(next);
    if (nextCategory !== category) {
      setAmountUnit(BASE_UNIT[nextCategory]);
      if (mode === 'goods-to-money') setAmount('');
      triggerRobotAnimation(nextCategory === 'weight' ? 'weight-mode' : 'volume-mode');
    } else {
      triggerRobotAnimation('nodding');
    }
    setJustSaved('');
    setOpenSheet(null);
  };

  const selectRate = (saved: SavedRate) => {
    triggerHaptic('light');
    changeRateUnit(saved.unit);
    setName(saved.name);
    setPrice(saved.price);
    setQuantity(saved.quantity);
    openField('amount');
  };

  const startNewRate = () => {
    playRetroSound('reset');
    triggerRobotAnimation('teleporting');
    setName('');
    setPrice('');
    setQuantity('');
    // Back to kg: after a "per 100 g" item, ₹80 for flour must not mean ₹80 per g.
    setUnit('kg');
    setAmount('');
    setAmountUnit('kg');
    openField('price');
  };

  const saveRate = (newName: string) => {
    const saved = { ...currentRate, name: newName };
    setOpenSheet(null);
    updateRates(rates => addRate(rates, saved))
      .then(rates => {
        setSavedRates(rates);
        setName(newName);
        setJustSaved(newName);
        playRetroSound('success');
        triggerHaptic('medium');
        triggerRobotAnimation('confirm-rate');
        setTimeout(() => triggerRobotAnimation('dancing'), 1700);
      })
      .catch(() => showCustomNotification(t.cannotSaveRate));
  };

  const deleteRate = (saved: SavedRate) => {
    playRetroSound('reset');
    updateRates(rates => removeRate(rates, saved))
      .then(setSavedRates)
      .catch(() => showCustomNotification(t.cannotDeleteRate));
  };

  const open = (sheet: OpenSheet) => {
    playRetroSound('select');
    triggerRobotAnimation(sheet === 'list' ? 'amazed' : 'scanning');
    setOpenSheet(sheet);
  };

  let message: string;
  if (isLeaving) message = t.pressBackAgain;
  else if (justSaved) message = t.rateSaved(justSaved);
  else if (answer) message = mode === 'money-to-goods' ? t.youGet(`₹${amount}`, answer) : t.itCosts(`${amount} ${t.units[amountUnit]}`, answer);
  else if (rate.price > 0 && !hasRate) message = t.quantityZero;
  else if (!hasRate) message = savedRates.length ? t.chooseOrType : t.typeFirstRate;
  else if (activeField !== 'amount') message = t.pressNext;
  else message = mode === 'money-to-goods' ? t.typeMoney : t.typeQuantity;

  const numberBox = (field: Field, label: string, placeholder: string, className: string) => {
    const value = fields[field][0];
    const isActive = activeField === field;
    return (
      <button
        onClick={() => {
          playRetroSound('select');
          openField(field);
        }}
        aria-label={label}
        aria-pressed={isActive}
        style={FIT_BOX}
        className={`min-w-0 rounded-lg border-2 bg-bg-dark text-white font-bold flex items-center overflow-hidden ${isActive ? 'border-accent shadow-[0_0_12px_rgba(239,239,187,0.4)]' : 'border-primary'} ${className}`}
      >
        {value ? (
          <span style={fitText(value)} className={isActive && replaceOnType ? 'bg-primary text-bg-dark rounded' : ''}>{value}</span>
        ) : (
          <span className="text-gray-400 font-normal">{placeholder}</span>
        )}
        {isActive && !(value && replaceOnType) && <span className="w-0.5 h-[1.1em] ml-0.5 bg-accent animate-pulse"></span>}
      </button>
    );
  };

  const unitButton = (value: Unit, label: string, sheet: OpenSheet, className: string) => (
    <button
      onClick={() => open(sheet)}
      aria-label={label}
      className={`flex-shrink-0 rounded-lg border-2 border-primary bg-bg-card text-white font-bold flex items-center justify-center gap-1.5 px-2.5 narrow:px-1.5 ${className}`}
    >
      {t.units[value]}
      <i aria-hidden="true" className="fas fa-chevron-down text-sm text-accent"></i>
    </button>
  );

  const modeButton = (value: Mode, label: string, from: string, to: string) => (
    <button
      onClick={() => changeMode(value)}
      aria-label={label}
      aria-pressed={mode === value}
      className={`h-11 rounded-lg border-2 text-lg font-bold flex items-center justify-center gap-3 transition-colors ${mode === value ? 'bg-primary border-accent text-bg-dark' : 'bg-bg-dark border-primary/60 text-white'}`}
    >
      {from}
      <i aria-hidden="true" className="fas fa-arrow-right text-sm"></i>
      {to}
    </button>
  );

  const unitChoices = (units: Unit[], selected: Unit, onChoose: (unit: Unit) => void) => (
    <div className="grid grid-cols-2 gap-2">
      {units.map(choice => (
        <button
          key={choice}
          onClick={() => onChoose(choice)}
          className={`h-14 rounded-lg border-2 text-xl font-bold ${choice === selected ? 'bg-primary border-accent text-bg-dark' : 'bg-bg-dark border-primary text-white'}`}
        >
          {t.units[choice]}
        </button>
      ))}
    </div>
  );

  const playButton = (icon: string, title: string, about: string, onClick: () => void) => (
    <button onClick={onClick} className="w-full min-h-[4rem] px-3 py-1.5 flex items-center gap-3 rounded-lg border-2 border-accent bg-primary text-bg-dark text-left">
      <i aria-hidden="true" className={`fas ${icon} w-8 text-center text-2xl`}></i>
      <span>
        <span className="block text-lg font-bold leading-tight">{title}</span>
        <span className="block text-sm font-medium leading-tight">{about}</span>
      </span>
    </button>
  );

  const autoSpeakSwitch = (
    <button
      role="switch"
      aria-checked={isAutoSpeakOn}
      onClick={onSwitchAutoSpeak}
      className="w-full min-h-[3.5rem] px-3 py-1.5 flex items-center gap-3 rounded-lg border-2 border-primary bg-bg-dark text-left"
    >
      <i aria-hidden="true" className="fas fa-bullhorn w-8 text-center text-xl text-accent"></i>
      <span className="flex-1 text-white text-base font-bold leading-tight">{t.autoSpeak}</span>
      <span aria-hidden="true" className={`w-12 h-7 p-1 flex rounded-full ${isAutoSpeakOn ? 'bg-accent justify-end' : 'bg-gray-600'}`}>
        <span className={`w-5 h-5 rounded-full ${isAutoSpeakOn ? 'bg-bg-dark' : 'bg-gray-300'}`}></span>
      </span>
    </button>
  );

  const settingButtons = (className: string) => (
    <div className={`flex-shrink-0 flex gap-1.5 ${className}`}>
      <button
        onClick={() => {
          playRetroSound('select');
          triggerRobotAnimation('nodding');
          onSwitchLanguage();
        }}
        aria-label={t.otherLanguageName}
        className="w-11 h-11 rounded-lg border-2 border-accent bg-bg-dark text-accent text-base font-bold"
      >
        {t.otherLanguage}
      </button>
      <button
        onClick={onSwitchSound}
        aria-label={isSoundOn ? t.soundOff : t.soundOn}
        className={`w-11 h-11 rounded-lg border-2 bg-bg-dark text-lg ${isSoundOn ? 'border-primary text-white' : 'border-red-500 text-red-400'}`}
      >
        <i aria-hidden="true" className={`fas ${isSoundOn ? 'fa-volume-up' : 'fa-volume-mute'}`}></i>
      </button>
    </div>
  );

  const goodsLabel = t.units[BASE_UNIT[category]];

  return (
    <>
      {/* Robot + what to do now. It shares the free height with the amount and the
          answer below, so that neither is squeezed on any phone. */}
      <div className="flex-grow flex-shrink-0 basis-14 min-h-0 max-h-32 mini:hidden flex items-center gap-1.5 px-2 narrow:px-1 border-b-2 border-primary bg-gradient-to-r from-bg-dark via-bg-card to-bg-dark relative">
        <button onClick={() => open('about')} aria-label={t.about} className="relative h-full flex-shrink-0">
          <Robot act={robotAct} isResting={openSheet === 'game' || openSheet === 'room'} className="h-full w-16" />
          <i aria-hidden="true" className="fas fa-gamepad absolute top-1 left-1 text-accent text-sm"></i>
        </button>
        <div className="chat-bubble-retro py-1.5 px-2.5 narrow:px-1.5">
          <div aria-live="polite" className="text-white text-base font-medium leading-tight narrow:text-sm line-clamp-2">{message}</div>
        </div>
        {settingButtons('')}
        {!isOnline && (
          <div className="absolute bottom-0.5 left-1 px-1.5 rounded bg-black/70 border border-amber-400/70 text-amber-300 text-sm font-bold">
            {t.offline}
          </div>
        )}
      </div>

      {/* Saved items */}
      <div className="flex-shrink-0 flex gap-2 px-3 pt-2 short:pt-1">
        <div className="fade-end flex-1 min-w-0 h-[3.25rem] short:h-11 flex items-center gap-2 overflow-x-auto">
          {savedRates.length === 0 && <div className="text-gray-300 text-sm">{t.noSavedItems}</div>}
          {savedRates.map(saved => {
            const isCurrent = rateKey(saved) === rateKey(currentRate) && isSameRate(saved, currentRate);
            return (
              <button
                key={rateKey(saved)}
                onClick={() => selectRate(saved)}
                aria-pressed={isCurrent}
                className={`flex-shrink-0 max-w-[9rem] h-[3.25rem] short:h-11 px-3 rounded-lg border-2 text-left ${isCurrent ? 'bg-primary/40 border-accent' : 'bg-bg-dark border-primary'}`}
              >
                <div className="text-white text-base font-bold truncate leading-tight">{saved.name || t.lastRate}</div>
                <div className="text-accent text-sm truncate leading-tight">{rateText(saved, t.units)}</div>
              </button>
            );
          })}
          <span className="w-3 flex-shrink-0"></span>
        </div>
        {/* On the shortest phones the header with these buttons is hidden. */}
        {settingButtons('hidden mini:flex')}
        {savedRates.length > 0 && (
          <>
            <button onClick={startNewRate} aria-label={t.newRate} className="w-11 h-[3.25rem] short:h-11 flex-shrink-0 rounded-lg border-2 border-accent bg-bg-dark text-accent text-xl">
              <i aria-hidden="true" className="fas fa-plus"></i>
            </button>
            <button onClick={() => open('list')} aria-label={t.savedItems} className="w-11 h-[3.25rem] short:h-11 flex-shrink-0 rounded-lg border-2 border-primary bg-bg-dark text-white text-xl">
              <i aria-hidden="true" className="fas fa-list-ul"></i>
            </button>
          </>
        )}
      </div>

      {/* Rate */}
      <div className="flex-shrink-0 mx-3 mt-2 short:mt-1 p-2 short:p-1.5 rounded-xl border-2 border-dark-blue bg-bg-card">
        <div className="flex items-center justify-between gap-2 h-10 short:h-9 mb-1.5 short:mb-0.5">
          <div className="text-accent text-lg font-bold truncate">{name || t.rate}</div>
          {isSaved ? (
            <div className="text-green-300 text-sm font-bold flex-shrink-0"><i aria-hidden="true" className="fas fa-check mr-1.5"></i>{t.saved}</div>
          ) : (
            <button
              onClick={() => {
                if (isUpdate) {
                  saveRate(name);
                } else {
                  setNameDraft(name);
                  open('name');
                }
              }}
              disabled={!hasRate}
              className="h-10 short:h-9 px-4 flex-shrink-0 rounded-lg border-2 border-accent text-accent text-base font-bold disabled:opacity-30"
            >
              <i aria-hidden="true" className="fas fa-bookmark mr-2"></i>{isUpdate ? t.update : t.save}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 h-12 text-2xl">
          <span className="text-white font-bold">₹</span>
          {numberBox('price', t.ratePrice, '0', 'flex-1 h-12 px-2 narrow:px-1')}
          <span className="text-gray-300 text-lg">/</span>
          {numberBox('quantity', t.rateQuantity, '1', 'w-16 narrow:w-14 h-12 px-2 narrow:px-1')}
          {unitButton(unit, t.rateUnit, 'rate-unit', 'h-12 text-lg')}
        </div>
      </div>

      {/* Which way round */}
      <div className="flex-shrink-0 grid grid-cols-2 gap-2 mx-3 mt-2 short:mt-1">
        {modeButton('money-to-goods', t.moneyToGoods, '₹', goodsLabel)}
        {modeButton('goods-to-money', t.goodsToMoney, goodsLabel, '₹')}
      </div>

      {/* Amount and answer */}
      <div className="flex-grow flex-shrink basis-36 tiny:basis-28 min-h-0 flex flex-col justify-evenly px-3 py-1">
        <div className="flex items-center gap-2 h-12 text-3xl">
          {mode === 'money-to-goods' && <span className="text-white font-bold">₹</span>}
          {numberBox('amount', t.amount, '0', 'flex-1 h-12 px-3')}
          {mode === 'goods-to-money' && unitButton(amountUnit, t.amountUnit, 'amount-unit', 'h-12 text-xl')}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 text-center" style={FIT_BOX}>
            <div
              data-answer
              className="text-accent font-black leading-tight text-[2.6rem] tiny:text-[2rem] whitespace-nowrap"
            >
              {answer ? <span style={fitText(`= ${answer}`)}>= {answer}</span> : <span className="text-gray-500">=</span>}
            </div>
            <div className="text-white text-lg leading-tight h-6 tiny:hidden">{spoken}</div>
          </div>
          {/* Works even when the sound is off: whoever presses it wants to hear. */}
          <button
            onClick={() => {
              lastReaction.current = calculation;
              if (isSpeaking) stopSpeaking();
              else speak(speech, true);
            }}
            disabled={!answer}
            aria-label={isSpeaking ? t.stopSpeaking : t.hearAnswer}
            className={`w-12 h-12 tiny:h-10 flex-shrink-0 rounded-lg border-2 text-xl disabled:opacity-30 ${isSpeaking ? 'border-accent bg-primary text-bg-dark' : 'border-accent bg-bg-dark text-accent'}`}
          >
            <i aria-hidden="true" className={`fas ${isSpeaking ? 'fa-stop' : 'fa-bullhorn'}`}></i>
          </button>
        </div>
      </div>

      <NumberPad t={t} onInput={typeKey} onDelete={deleteDigit} onClear={clearField} onNext={goToNextField} />

      {openSheet === 'rate-unit' && (
        <Sheet title={t.rateUnitTitle} closeLabel={t.close} onClose={() => setOpenSheet(null)}>
          {unitChoices([...UNITS.weight, ...UNITS.volume], unit, changeRateUnit)}
        </Sheet>
      )}
      {openSheet === 'amount-unit' && (
        <Sheet title={t.amountUnitTitle} closeLabel={t.close} onClose={() => setOpenSheet(null)}>
          {unitChoices(UNITS[category], amountUnit, choice => {
            playRetroSound('select');
            triggerRobotAnimation('nodding');
            setAmountUnit(choice);
            setOpenSheet(null);
          })}
        </Sheet>
      )}
      {openSheet === 'list' && (
        <Sheet title={t.savedItems} closeLabel={t.close} onClose={() => setOpenSheet(null)}>
          <SavedRates t={t} rates={savedRates} onSelect={selectRate} onDelete={deleteRate} />
        </Sheet>
      )}
      {openSheet === 'about' && (
        <Sheet title={t.about} closeLabel={t.close} onClose={() => setOpenSheet(null)}>
          <div className="space-y-2 mb-4">
            {playButton('fa-robot', t.roomTitle, t.roomAbout, () => setOpenSheet('room'))}
            {playButton('fa-gamepad', t.gameTitle, t.gameAbout, () => open('game'))}
            {autoSpeakSwitch}
          </div>
          <p className="text-white text-base mb-4">{t.aboutText}</p>
          <h2 className="text-accent text-base font-bold mb-2">{t.privacyTitle}</h2>
          <div className="text-gray-200 text-base space-y-2">
            {t.privacyText.map(line => <p key={line}>{line}</p>)}
          </div>
        </Sheet>
      )}
      {openSheet === 'game' && (
        <RobotGame t={t} onClose={() => setOpenSheet(null)} playRetroSound={playRetroSound} triggerHaptic={triggerHaptic} />
      )}
      {openSheet === 'room' && (
        <RobotRoom t={t} isSoundOn={isSoundOn} onSwitchSound={onSwitchSound} onClose={() => setOpenSheet(null)} />
      )}
      {openSheet === 'name' && (
        <Sheet title={t.saveTitle(currentText)} closeLabel={t.close} onClose={() => setOpenSheet(null)} atTop>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (nameDraft.trim()) saveRate(nameDraft.trim());
            }}
          >
            <label htmlFor="rateName" className="block text-white text-base mb-2">{t.itemName}</label>
            <input
              id="rateName"
              type="text"
              autoFocus
              autoComplete="off"
              enterKeyHint="done"
              maxLength={24}
              value={nameDraft}
              placeholder={category === 'volume' ? t.exampleVolume : t.exampleWeight}
              onChange={(e) => setNameDraft(e.target.value)}
              className="input-retro w-full h-14 px-3 mb-3 rounded-lg text-white text-xl font-bold placeholder:text-gray-400 placeholder:font-normal"
            />
            <button type="submit" disabled={!nameDraft.trim()} className="w-full h-14 rounded-lg border-2 border-accent bg-primary text-bg-dark text-xl font-bold disabled:opacity-40">
              {t.save}
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
};

export default LogicCalculation;
