import type { NewEvent } from '../modules/events/event.repository';

// A demo event is placed relative to the day it is seeded, so the demo stays upcoming:
// daysFromNow days after today's date in India, at a round local time.
export interface DemoEvent extends Omit<NewEvent, 'startsAt'> {
  daysFromNow: number;
  istHour: number;
  istMinute: number;
}

// Two events per category, prices from free to ₹4,999 (in paise, D6), one event with only 3 seats
// left and one sold out, so every state the UI shows has an example. The names carry no year
// because the dates move with each seed.
export const DEMO_EVENTS: readonly DemoEvent[] = [
  {
    code: 'JAZZ-NIGHT',
    name: 'Monsoon Jazz Night',
    category: 'concert',
    venue: 'Harbour Hall, Mumbai',
    priceInPaise: 149900,
    seatsAvailable: 120,
    daysFromNow: 3,
    istHour: 19,
    istMinute: 30,
  },
  {
    code: 'T20-FINAL',
    name: 'City T20 Final',
    category: 'sports',
    venue: 'Lakeside Stadium, Kolkata',
    priceInPaise: 79900,
    seatsAvailable: 0,
    daysFromNow: 7,
    istHour: 19,
    istMinute: 0,
  },
  {
    code: 'INDIE-FEST',
    name: 'Indie Rock Festival',
    category: 'concert',
    venue: 'Riverside Grounds, Pune',
    priceInPaise: 249900,
    seatsAvailable: 3,
    daysFromNow: 10,
    istHour: 17,
    istMinute: 0,
  },
  {
    code: 'HAMLET-HINDI',
    name: 'Hamlet in Hindi',
    category: 'theatre',
    venue: 'Little Stage Theatre, Delhi',
    priceInPaise: 99900,
    seatsAvailable: 80,
    daysFromNow: 14,
    istHour: 19,
    istMinute: 30,
  },
  {
    code: 'DEVCONF',
    name: 'DevConf India',
    category: 'conference',
    venue: 'Convention Centre, Bengaluru',
    priceInPaise: 499900,
    seatsAvailable: 300,
    daysFromNow: 21,
    istHour: 9,
    istMinute: 30,
  },
  {
    code: 'STANDUP-SAT',
    name: 'Saturday Stand-up Special',
    category: 'theatre',
    venue: 'Courtyard Theatre, Chennai',
    priceInPaise: 39900,
    seatsAvailable: 60,
    daysFromNow: 30,
    istHour: 20,
    istMinute: 0,
  },
  {
    code: 'AI-SUMMIT',
    name: 'Applied AI Summit',
    category: 'conference',
    venue: 'Tech Park Auditorium, Hyderabad',
    priceInPaise: 0,
    seatsAvailable: 150,
    daysFromNow: 45,
    istHour: 10,
    istMinute: 0,
  },
  {
    code: 'HILL-HALF',
    name: 'Hill City Half Marathon',
    category: 'sports',
    venue: 'Ridge Road, Shimla',
    priceInPaise: 59900,
    seatsAvailable: 500,
    daysFromNow: 60,
    istHour: 6,
    istMinute: 0,
  },
];
