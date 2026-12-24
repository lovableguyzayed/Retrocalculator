import React, { useEffect, useState } from "react";
import NumberPad from "./NumberPad";
import Robot, { RobotState } from "./Robot";
import SavedRates from "./SavedRates";
import Sheet from "./Sheet";
import { Category, UNITS, Unit, appendKey, categoryOf, costOf, formatGoods, formatMoney, goodsFor, spokenGoods, unitLabel } from "../calc";
import { SavedRate, addRate, loadRates, rateKey, rateText, removeRate, updateRates } from "../savedRates";

export type RetroSound = 'beep' | 'confirm' | 'success' | 'select' | 'reset';

type Field = 'price' | 'quantity' | 'amount';
type Mode = 'money-to-goods' | 'goods-to-money';
type OpenSheet = 'rate-unit' | 'amount-unit' | 'name' | 'list' | null;

interface LogicCalculationProps {
  robotState: RobotState;
  isOnline: boolean;
  playRetroSound: (type: RetroSound) => void;
  triggerHaptic: (intensity?: 'light' | 'medium' | 'heavy') => void;
  triggerRobotAnimation: (animation: RobotState) => void;
  showCustomNotification: (message: string) => void;
}

const BASE_UNIT: Record<Category, Unit> = { weight: 'kg', volume: 'l' };

const toNumber = (text: string) => parseFloat(text) || 0;

const LogicCalculation: React.FC<LogicCalculationProps> = ({
  robotState,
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
  const [notice, setNotice] = useState('');

  const category = categoryOf(unit);
  // The empty quantity box shows a "1", so empty means 1.
  const rate = { price: toNumber(price), quantity: quantity === '' ? 1 : toNumber(quantity), unit };
  const hasRate = rate.price > 0 && rate.quantity > 0;
  const currentRate: SavedRate = { name, category, price: String(rate.price), quantity: String(rate.quantity), unit };
  const currentText = rateText(currentRate);
  const isSaved = name !== '' && savedRates.some(r => rateKey(r) === rateKey(currentRate) && rateText(r) === currentText);
  const isUpdate = name !== '' && savedRates.some(r => rateKey(r) === rateKey(currentRate));

  // The answer is always worked out from what is on the screen, never stored,
  // so it cannot be left over from an earlier rate.
  const amountValue = toNumber(amount);
  let answer = '';
  let spoken = '';
  if (hasRate && amountValue > 0) {
    if (mode === 'money-to-goods') {
      const goods = goodsFor(amountValue, rate);
      answer = formatGoods(goods.value, goods.unit);
      spoken = spokenGoods(goods.value, goods.unit);
    } else {
      answer = formatMoney(costOf(amountValue, amountUnit, rate));
    }
  }

  useEffect(() => {
    loadRates()
      .then(setSavedRates)
      .catch(() => showCustomNotification('Could not open your saved rates. Please close the app and open it again.'));
  }, []);

  // Remember a rate even if the user never names it.
  useEffect(() => {
    if (!hasRate || name) return;
    const timer = setTimeout(() => {
      updateRates(rates => (rates.some(r => r.name && rateText(r) === currentText) ? rates : addRate(rates, currentRate)))
        .then(setSavedRates)
        .catch(() => {}); // already reported when the saved rates were opened
    }, 800);
    return () => clearTimeout(timer);
  }, [hasRate, name, currentText]);

  // Let the robot react once the user stops typing.
  useEffect(() => {
    if (!answer) return;
    const timer = setTimeout(() => triggerRobotAnimation(mode === 'money-to-goods' ? 'excited' : 'celebrating'), 700);
    return () => clearTimeout(timer);
  }, [answer]);

  const fields: Record<Field, [string, (value: string) => void]> = {
    price: [price, setPrice],
    quantity: [quantity, setQuantity],
    amount: [amount, setAmount]
  };

  const openField = (field: Field) => {
    setActiveField(field);
    setReplaceOnType(true);
    setNotice('');
  };

  const typeKey = (key: string) => {
    playRetroSound('beep');
    const [value, setValue] = fields[activeField];
    setValue(appendKey(replaceOnType ? '' : value, key));
    setReplaceOnType(false);
    setNotice('');
  };

  const deleteDigit = () => {
    playRetroSound('beep');
    const [value, setValue] = fields[activeField];
    setValue(value.slice(0, -1));
    setReplaceOnType(false);
    setNotice('');
  };

  const clearField = () => {
    playRetroSound('reset');
    triggerRobotAnimation('glitching');
    fields[activeField][1]('');
    setNotice('');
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
    setNotice('');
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
        setNotice(`${newName} saved: ${rateText(saved)}`);
        playRetroSound('success');
        triggerHaptic('medium');
        triggerRobotAnimation('confirm-rate');
        setTimeout(() => triggerRobotAnimation('dancing'), 1700);
      })
      .catch(() => showCustomNotification('This rate could not be saved on the phone. You can still calculate with it now.'));
  };

  const deleteRate = (saved: SavedRate) => {
    playRetroSound('reset');
    updateRates(rates => removeRate(rates, saved))
      .then(setSavedRates)
      .catch(() => showCustomNotification('This rate could not be deleted. Please try again.'));
  };

  const open = (sheet: OpenSheet) => {
    playRetroSound('select');
    triggerRobotAnimation(sheet === 'list' ? 'amazed' : 'scanning');
    setOpenSheet(sheet);
  };

  let message: string;
  if (notice) message = notice;
  else if (answer) message = mode === 'money-to-goods' ? `₹${amount} gives ${answer}` : `${amount} ${unitLabel(amountUnit)} costs ${answer}`;
  else if (rate.price > 0 && !hasRate) message = 'Quantity cannot be 0.';
  else if (!hasRate) message = savedRates.length ? 'Tap an item, or type a new rate.' : 'Hello! Type the rate, like 42.';
  else if (activeField !== 'amount') message = 'Now press NEXT.';
  else message = mode === 'money-to-goods' ? 'Type the money, like 100.' : 'Type the quantity, like 2.5.';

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
        className={`min-w-0 rounded-lg border-2 bg-bg-dark text-white font-bold flex items-center overflow-hidden ${isActive ? 'border-accent shadow-[0_0_12px_rgba(239,239,187,0.4)]' : 'border-primary'} ${className}`}
      >
        {value ? (
          <span className={isActive && replaceOnType ? 'bg-primary text-bg-dark rounded px-0.5' : ''}>{value}</span>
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
      className={`flex-shrink-0 rounded-lg border-2 border-primary bg-bg-card text-white font-bold flex items-center justify-center gap-1.5 px-2.5 ${className}`}
    >
      {unitLabel(value)}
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
          {unitLabel(choice)}
        </button>
      ))}
    </div>
  );

  const goodsLabel = unitLabel(BASE_UNIT[category]);

  return (
    <>
      {/* Robot + what to do now */}
      <div className="h-[12vh] max-h-[120px] short:h-14 mini:hidden flex-shrink-0 flex items-center gap-3 px-3 border-b-2 border-primary bg-gradient-to-r from-bg-dark via-bg-card to-bg-dark relative">
        <Robot state={robotState} />
        <div className="chat-bubble-retro">
          <div aria-live="polite" className="text-white text-base font-medium leading-snug line-clamp-2">{message}</div>
        </div>
        {!isOnline && (
          <div className="absolute top-1 right-2 px-1.5 rounded bg-black/70 border border-amber-400/70 text-amber-300 text-sm font-bold">
            OFFLINE
          </div>
        )}
      </div>

      {/* Saved items */}
      <div className="flex-shrink-0 flex gap-2 px-3 pt-2 short:pt-1">
        <div className="flex-1 min-w-0 h-[52px] short:h-11 flex items-center gap-2 overflow-x-auto">
          {savedRates.length === 0 && <div className="text-gray-300 text-sm">Your saved items will show here.</div>}
          {savedRates.map(saved => {
            const isCurrent = rateKey(saved) === rateKey(currentRate) && rateText(saved) === currentText;
            return (
              <button
                key={rateKey(saved)}
                onClick={() => selectRate(saved)}
                aria-pressed={isCurrent}
                className={`flex-shrink-0 max-w-[9rem] h-[52px] short:h-11 px-3 rounded-lg border-2 text-left ${isCurrent ? 'bg-primary/40 border-accent' : 'bg-bg-dark border-primary'}`}
              >
                <div className="text-white text-base font-bold truncate leading-tight">{saved.name || 'Last rate'}</div>
                <div className="text-accent text-sm truncate leading-tight">{rateText(saved)}</div>
              </button>
            );
          })}
        </div>
        {savedRates.length > 0 && (
          <>
            <button onClick={startNewRate} aria-label="New rate" className="w-11 h-[52px] short:h-11 flex-shrink-0 rounded-lg border-2 border-accent bg-bg-dark text-accent text-xl">
              <i aria-hidden="true" className="fas fa-plus"></i>
            </button>
            <button onClick={() => open('list')} aria-label="All saved items" className="w-11 h-[52px] short:h-11 flex-shrink-0 rounded-lg border-2 border-primary bg-bg-dark text-white text-xl">
              <i aria-hidden="true" className="fas fa-list-ul"></i>
            </button>
          </>
        )}
      </div>

      {/* Rate */}
      <div className="flex-shrink-0 mx-3 mt-2 short:mt-1 p-2 short:p-1.5 rounded-xl border-2 border-dark-blue bg-bg-card">
        <div className="flex items-center justify-between gap-2 h-10 short:h-9 mb-1.5 short:mb-0.5">
          <div className="text-accent text-lg font-bold truncate">{name || 'Rate'}</div>
          {isSaved ? (
            <div className="text-green-300 text-sm font-bold flex-shrink-0"><i aria-hidden="true" className="fas fa-check mr-1.5"></i>SAVED</div>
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
              <i aria-hidden="true" className="fas fa-bookmark mr-2"></i>{isUpdate ? 'UPDATE' : 'SAVE'}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 h-12 text-2xl">
          <span className="text-white font-bold">₹</span>
          {numberBox('price', 'Rate price', '0', 'flex-1 h-12 px-2')}
          <span className="text-gray-300 text-lg">/</span>
          {numberBox('quantity', 'Rate quantity', '1', 'w-16 h-12 px-2')}
          {unitButton(unit, 'Rate unit', 'rate-unit', 'h-12 text-lg')}
        </div>
      </div>

      {/* Which way round */}
      <div className="flex-shrink-0 grid grid-cols-2 gap-2 mx-3 mt-2 short:mt-1">
        {modeButton('money-to-goods', 'How much will I get for this money', '₹', goodsLabel)}
        {modeButton('goods-to-money', 'How much will this quantity cost', goodsLabel, '₹')}
      </div>

      {/* Amount and answer */}
      <div className="flex-1 min-h-0 flex flex-col justify-evenly px-3 py-1">
        <div className="flex items-center gap-2 h-12 text-3xl">
          {mode === 'money-to-goods' && <span className="text-white font-bold">₹</span>}
          {numberBox('amount', 'Amount', '0', 'flex-1 h-12 px-3')}
          {mode === 'goods-to-money' && unitButton(amountUnit, 'Amount unit', 'amount-unit', 'h-12 text-xl')}
        </div>
        <div className="text-center">
          <div
            data-answer
            className={`text-accent font-black leading-tight ${answer.length > 13 ? 'text-3xl' : 'text-[2.6rem] tiny:text-[2rem]'}`}
          >
            {answer ? `= ${answer}` : <span className="text-gray-500">=</span>}
          </div>
          <div className="text-white text-lg leading-tight h-6 tiny:hidden">{spoken}</div>
        </div>
      </div>

      <NumberPad onInput={typeKey} onDelete={deleteDigit} onClear={clearField} onNext={goToNextField} />

      {openSheet === 'rate-unit' && (
        <Sheet title="Rate is for" onClose={() => setOpenSheet(null)}>
          {unitChoices([...UNITS.weight, ...UNITS.volume], unit, changeRateUnit)}
        </Sheet>
      )}
      {openSheet === 'amount-unit' && (
        <Sheet title="Quantity in" onClose={() => setOpenSheet(null)}>
          {unitChoices(UNITS[category], amountUnit, choice => {
            playRetroSound('select');
            triggerRobotAnimation('nodding');
            setAmountUnit(choice);
            setOpenSheet(null);
          })}
        </Sheet>
      )}
      {openSheet === 'list' && (
        <Sheet title="Saved items" onClose={() => setOpenSheet(null)}>
          <SavedRates rates={savedRates} onSelect={selectRate} onDelete={deleteRate} />
        </Sheet>
      )}
      {openSheet === 'name' && (
        <Sheet title={`Save ${currentText}`} onClose={() => setOpenSheet(null)} atTop>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (nameDraft.trim()) saveRate(nameDraft.trim());
            }}
          >
            <label htmlFor="rateName" className="block text-white text-base mb-2">Item name</label>
            <input
              id="rateName"
              type="text"
              autoFocus
              autoComplete="off"
              enterKeyHint="done"
              maxLength={24}
              value={nameDraft}
              placeholder={category === 'volume' ? 'Milk' : 'Rice'}
              onChange={(e) => setNameDraft(e.target.value)}
              className="input-retro w-full h-14 px-3 mb-3 rounded-lg text-white text-xl font-bold placeholder:text-gray-400 placeholder:font-normal"
            />
            <button type="submit" disabled={!nameDraft.trim()} className="w-full h-14 rounded-lg border-2 border-accent bg-primary text-bg-dark text-xl font-bold disabled:opacity-40">
              SAVE
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
};

export default LogicCalculation;
