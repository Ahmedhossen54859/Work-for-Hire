'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');
const { hashPassword } = require('./lib');

const root = path.join(__dirname, '..');

function open(file = path.join(root, 'database', 'workhub.db')) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(fs.readFileSync(path.join(root, 'database', 'schema.sql'), 'utf8'));
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) seed(db);
  return db;
}

function relDate(days) {
  return new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
}

function seed(db) {
  db.exec('BEGIN');
  try {
    const insUser = db.prepare('INSERT OR IGNORE INTO users (name,email,password_hash,role,phone) VALUES (?,?,?,?,?)');
    insUser.run('Site Admin', 'admin@workhub.local', hashPassword('Admin123!'), 'admin', null);
    insUser.run('Paulius Poster', 'poster@workhub.local', hashPassword('Poster123!'), 'poster', '+370 600 00001');
    insUser.run('Greta Poster', 'greta@workhub.local', hashPassword('Poster123!'), 'poster', '+370 600 00002');
    insUser.run('Wanda Worker', 'worker@workhub.local', hashPassword('Worker123!'), 'worker', '+370 600 00003');
    insUser.run('Tomas Worker', 'tomas@workhub.local', hashPassword('Worker123!'), 'worker', '+370 600 00004');

    const insCat = db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)');
    ['Moving & hauling', 'Cleaning', 'Assembly', 'Garden & yard', 'Errands & help'].forEach(c => insCat.run(c));

    const userId = email => db.prepare('SELECT id FROM users WHERE email=?').get(email).id;
    const catId = name => db.prepare('SELECT id FROM categories WHERE name=?').get(name).id;

    const demoJobs = [
      {
        poster: 'poster@workhub.local', category: 'Moving & hauling',
        title: 'Help carry sofa down one flight of stairs',
        description: 'Three-seater fabric sofa needs moving from a second-floor apartment to a ground-floor van. Two people total; I will help on the other end.',
        amount: 45, location: 'Naujamiestis, Vilnius', work_date: relDate(3), work_time: '10:00',
        status: 'approved', admin_note: null, worker: null
      },
      {
        poster: 'greta@workhub.local', category: 'Cleaning',
        title: 'Deep clean two-bedroom apartment kitchen and bath',
        description: 'Standard end-of-week clean focusing on kitchen counters, oven exterior, sink, tiles, and bathroom fixtures. Cleaning supplies and mop provided.',
        amount: 75, location: 'Žvėrynas, Vilnius', work_date: relDate(4), work_time: '09:30',
        status: 'approved', admin_note: null, worker: null
      },
      {
        poster: 'poster@workhub.local', category: 'Assembly',
        title: 'Assemble IKEA Pax wardrobe and two nightstands',
        description: 'Flat-pack wardrobe frame with sliding doors plus two small bedside tables. Cordless drill and hex keys are ready on site.',
        amount: 60, location: 'Šnipiškės, Vilnius', work_date: relDate(5), work_time: '14:00',
        status: 'approved', admin_note: null, worker: null
      },
      {
        poster: 'greta@workhub.local', category: 'Garden & yard',
        title: 'Clear fallen leaves and bag garden waste',
        description: 'Small courtyard lawn and driveway need raking and packing into heavy-duty garden sacks. Rake and bags are in the shed.',
        amount: 40, location: 'Antakalnis, Vilnius', work_date: relDate(6), work_time: '11:00',
        status: 'approved', admin_note: null, worker: null
      },
      {
        poster: 'poster@workhub.local', category: 'Errands & help',
        title: 'Pick up flat-pack boxes from depot and deliver',
        description: 'Collect three medium cardboard parcels (under 12 kg each) from the pickup desk and bring them to my ground-floor entrance.',
        amount: 35, location: 'Paupys, Vilnius', work_date: relDate(7), work_time: '16:30',
        status: 'approved', admin_note: null, worker: null
      },
      {
        poster: 'greta@workhub.local', category: 'Moving & hauling',
        title: 'Load 15 moving boxes into rental van',
        description: 'All boxes are packed, taped, and stacked by the front door on the first floor. Should take about 60–90 minutes.',
        amount: 55, location: 'Centras, Vilnius', work_date: relDate(8), work_time: '08:30',
        status: 'approved', admin_note: null, worker: null
      },
      {
        poster: 'poster@workhub.local', category: 'Cleaning',
        title: 'Wash five balcony windows after renovation',
        description: 'Remove light dust and water marks from five accessible balcony glass panels using squeegee and glass cleaner provided.',
        amount: 50, location: 'Justiniškės, Vilnius', work_date: relDate(9), work_time: '12:00',
        status: 'pending', admin_note: null, worker: null
      },
      {
        poster: 'greta@workhub.local', category: 'Assembly',
        title: 'Mount wall shelves and TV bracket in living room',
        description: 'Install two floating wooden shelves and one VESA TV mount onto a concrete wall. Dowels and screws included; bring a hammer drill if possible.',
        amount: 65, location: 'Užupis, Vilnius', work_date: relDate(10), work_time: '15:00',
        status: 'pending', admin_note: null, worker: null
      },
      {
        poster: 'poster@workhub.local', category: 'Garden & yard',
        title: 'Trim hedge along front walkway and sweep path',
        description: 'Neaten a 12-metre privet hedge along the front gate and sweep trimmings into the compost bin. Electric trimmer available.',
        amount: 50, location: 'Baltupiai, Vilnius', work_date: relDate(2), work_time: '13:00',
        status: 'assigned', admin_note: null, worker: 'tomas@workhub.local'
      },
      {
        poster: 'poster@workhub.local', category: 'Errands & help',
        title: 'Deliver holiday parcels to three city post lockers',
        description: 'Drop off six pre-labelled gift parcels at three nearby parcel lockers in the city centre and send photo confirmation.',
        amount: 45, location: 'Senamiestis, Vilnius', work_date: relDate(-3), work_time: '11:30',
        status: 'completed', admin_note: null, worker: 'worker@workhub.local'
      },
      {
        poster: 'greta@workhub.local', category: 'Moving & hauling',
        title: 'Rewire bathroom ceiling lights and replace breaker',
        description: 'Need someone to rewire two damp-zone bathroom light fixtures and swap a 16A circuit breaker in the main panel.',
        amount: 120, location: 'Fabijoniškės, Vilnius', work_date: relDate(6), work_time: '17:00',
        status: 'rejected', admin_note: 'Electrical wiring requires a licensed electrician and is outside platform scope.', worker: null
      }
    ];

    const findJob = db.prepare('SELECT id FROM jobs WHERE poster_id=? AND title=?');
    const insJob = db.prepare(`INSERT INTO jobs (poster_id,category_id,title,description,amount,location,work_date,work_time,status,admin_note,worker_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`);

    const jobIds = new Map();
    for (const j of demoJobs) {
      const pid = userId(j.poster);
      const existing = findJob.get(pid, j.title);
      if (existing) {
        jobIds.set(j.title, existing.id);
      } else {
        const res = insJob.run(
          pid, catId(j.category), j.title, j.description, j.amount,
          j.location, j.work_date, j.work_time, j.status, j.admin_note,
          j.worker ? userId(j.worker) : null
        );
        jobIds.set(j.title, res.lastInsertRowid);
      }
    }

    const demoApps = [
      { title: 'Help carry sofa down one flight of stairs', worker: 'worker@workhub.local', message: 'I live nearby and have lifting straps if helpful.', status: 'pending' },
      { title: 'Deep clean two-bedroom apartment kitchen and bath', worker: 'worker@workhub.local', message: 'Available Thursday morning with thorough cleaning experience.', status: 'pending' },
      { title: 'Deep clean two-bedroom apartment kitchen and bath', worker: 'tomas@workhub.local', message: 'Happy to help out and can arrive at 09:30 sharp.', status: 'pending' },
      { title: 'Assemble IKEA Pax wardrobe and two nightstands', worker: 'tomas@workhub.local', message: 'Built several Pax wardrobes before and have my own bits.', status: 'pending' },
      { title: 'Pick up flat-pack boxes from depot and deliver', worker: 'worker@workhub.local', message: 'Have a hatchback and can pick up straight after 16:00.', status: 'pending' },
      { title: 'Trim hedge along front walkway and sweep path', worker: 'tomas@workhub.local', message: 'Experienced with garden trimming and cleanup.', status: 'accepted' },
      { title: 'Trim hedge along front walkway and sweep path', worker: 'worker@workhub.local', message: 'I can cover this afternoon slot if still open.', status: 'declined' },
      { title: 'Deliver holiday parcels to three city post lockers', worker: 'worker@workhub.local', message: 'Can complete all three locker drop-offs before noon.', status: 'accepted' }
    ];

    const insApp = db.prepare('INSERT OR IGNORE INTO applications (job_id,worker_id,message,status) VALUES (?,?,?,?)');
    for (const a of demoApps) {
      const jid = jobIds.get(a.title);
      if (jid) insApp.run(jid, userId(a.worker), a.message, a.status);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = { open, seed };
