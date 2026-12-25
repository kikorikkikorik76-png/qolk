'use strict';
const C=(name,...lines)=>({name,code:lines.join('\n')});
const START='if "coins" not in globals(): coins = {}';
const TEMPLATES=[
 {title:'🎰 Казино (монеты игровые)',commands:[
  C('start',START,'coins.setdefault(user_id, 100)','print(f"🎰 Привет, {user_name}! Монет: {coins[user_id]}", button=[("Крутить за 10","spin 10"),("Крутить за 50","spin 50"),("Бонус","bonus"),("Топ","top")])','names = globals().get("names", {})','names[user_id] = user_name'),
  C('spin','import random',START,'coins.setdefault(user_id, 100)','bet = int(input()) if input().isdigit() else 10','again = [("Ещё раз", "spin " + str(bet)), ("Меню", "start")]','if bet < 1 or bet > coins[user_id]:','    print("Не хватает монет", button=[("Бонус","bonus"),("Меню","start")])','else:','    r = [random.choice(["🍒","🍋","🔔","💎"]) for i in range(3)]','    win = bet * 8 if len(set(r)) == 1 else (bet if len(set(r)) == 2 else 0)','    coins[user_id] += win - bet','    print(f"{\' \'.join(r)}\\nВыигрыш: {win}\\nМонет: {coins[user_id]}", button=again)'),
  C('bonus','import time',START,'if "last" not in globals(): last = {}','now = time.time()','if now - last.get(user_id, 0) < 3600:','    print("Бонус раз в час", button=("Меню","start"))','else:','    last[user_id] = now','    coins[user_id] = coins.get(user_id, 100) + 100','    print(f"+100. Монет: {coins[user_id]}", button=("Меню","start"))'),
  C('top',START,'names = globals().get("names", {})','best = sorted(coins.items(), key=lambda x: -x[1])[:10]','print("🏆 Топ:\\n" + "\\n".join([f"{i+1}. {names.get(u, u)} — {c}" for i, (u, c) in enumerate(best)]), button=("Меню","start"))')]},
 {title:'✊ Камень-ножницы-бумага',commands:[
  C('knb','print("Выбирай", button=[("✊","hod камень"),("✌️","hod ножницы"),("✋","hod бумага")])'),
  C('hod','import random','v = ["камень","ножницы","бумага"]','me = input()','if me not in v:','    print("Нажми кнопку", button="knb")','else:','    bot = random.choice(v)','    d = (v.index(bot) - v.index(me)) % 3','    print(f"У меня {bot}. " + ["Ничья","Ты выиграл","Я выиграл"][d], button=("Ещё","knb"))')]},
 {title:'❓ Викторина',commands:[
  C('quiz','print("Сколько ног у паука?", button=[("6","answer 6"),("8","answer 8"),("10","answer 10")])'),
  C('answer','if input() == "8":','    print("✅ Верно!", button=("Ещё раз","quiz"))','else:','    print("❌ Нет", button=("Ещё раз","quiz"))')]},
 {title:'🛠 Полезное: эхо, кубик, счётчик',commands:[
  C('echo','print(input() or "Напиши: /echo текст")'),
  C('dice','import random','print(f"🎲 {random.randint(1, 6)}", button="dice")'),
  C('count','count = globals().get("count", 0) + 1','print(f"Нажали {count} раз", button="count")'),
  C('me','print(f"Ты {user_name}, id {user_id}")')]}
];
