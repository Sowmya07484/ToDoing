# ToDoing

A local fantasy adventure for daily commitments. Built with React, Vite, TypeScript, Tailwind CSS and Phaser 3.

## Start

Requires Node.js 20.19+ or 22.12+.

~~~sh
npm install
npm run dev
~~~

Open http://127.0.0.1:4179.

For a production build:

~~~sh
npm run build
npm run preview
~~~

## Play

Create a hero, pick one to three missions, and assign one distraction to each. In battle, match the displayed direction using arrow keys, WASD, or the on-screen rune buttons. Wrong inputs and timed enemy attacks cost hearts. Retry if you lose. Each mission has its own enemy, rune sequence and personal speed record.

After victory, Quick Complete simulates the commitment. Pomodoro Focus runs a real 25 minute timer that can be paused and resumed. Each completed commitment awards 40 XP and 20 coins. Completing all selected commitments finishes the day.

The journey map tracks 21 days across three worlds and five milestone passes. Spend earned coins in the store on outfits or Focus, Shield and Energy potions. Use potions in battle.

Progress is saved in this browser's localStorage. A battle in progress restarts on reload; an active focus timer retains its deadline. No account or server is required.
