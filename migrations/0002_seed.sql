-- TCPC K5 PTA Hub — Seed Data Migration

INSERT OR IGNORE INTO event_categories (id, label, bg, text, border, dot, sort_order) VALUES
  ('fundraiser', 'Fundraiser', 'bg-amber-50', 'text-amber-800', 'border-amber-200', 'bg-amber-500', 1),
  ('family-night', 'Family Night', 'bg-rose-50', 'text-rose-800', 'border-rose-200', 'bg-rose-500', 2),
  ('volunteer', 'Volunteer', 'bg-teal-50', 'text-teal-800', 'border-teal-200', 'bg-teal-600', 3),
  ('meeting', 'PTA Meeting', 'bg-indigo-50', 'text-indigo-800', 'border-indigo-200', 'bg-indigo-500', 4),
  ('spirit-day', 'Spirit Day', 'bg-purple-50', 'text-purple-800', 'border-purple-200', 'bg-purple-500', 5),
  ('academic', 'Academic & STEM', 'bg-emerald-50', 'text-emerald-800', 'border-emerald-200', 'bg-emerald-600', 6);

INSERT OR IGNORE INTO events (id, title, date, end_date, all_day, start_time, end_time, location, category, grades_json, description, organizer) VALUES
  ('evt-winter-fair', 'Winter Book Fair & Cocoa Social', '2026-12-15', '2026-12-17', 0, '15:30', '19:00', 'School Library & Courtyard', 'fundraiser', '["K","1st","2nd","3rd","4th","5th"]', 'Browse hundreds of K5 picture books, early readers, and chapter books! Warm cocoa and cookies served in the courtyard. 25% of all sales go straight to classroom libraries.', 'Maya Lin (Book Fair Chair)'),
  ('evt-pta-meeting-dec', 'December General PTA Meeting', '2026-12-17', NULL, 0, '18:30', '19:45', 'Multipurpose Room & Zoom', 'meeting', '["K","1st","2nd","3rd","4th","5th"]', 'Mid-year budget review, spring playground shade structure vote, and planning kickoff for the January STEM Showcase. Free childcare provided in Room 104.', 'David Alvarez (PTA President)'),
  ('evt-pajama-day', 'Cozy Pajama & Read-In Spirit Day', '2026-12-18', NULL, 1, '08:15', '14:45', 'All K5 Classrooms', 'spirit-day', '["K","1st","2nd","3rd","4th","5th"]', 'Students and staff are invited to wear school-appropriate pajamas and bring a favorite stuffed reading buddy for our afternoon school-wide Read-In.', 'Spirit Committee'),
  ('evt-teacher-treats', 'Staff Cookie & Appreciation Bar', '2026-12-21', NULL, 0, '08:00', '13:30', 'Teachers Lounge', 'volunteer', '["K","1st","2nd","3rd","4th","5th"]', 'Help us spoil our amazing TCPC teachers and staff before winter break with homemade or store-bought treats, coffee, and thank-you notes.', 'Priya Nair (Hospitality Lead)'),
  ('evt-stem-night', 'K5 Family STEM & Robotics Night', '2027-01-14', NULL, 0, '17:30', '19:30', 'Gymnasium & Science Wing', 'academic', '["K","1st","2nd","3rd","4th","5th"]', 'Hands-on engineering tables for every grade level: marshmallow towers for K–1, paper circuits for 2nd–3rd, and LEGO robotics demos for 4th–5th graders!', 'Samira Okafor (Enrichment Chair)'),
  ('evt-movie-night', 'Family Movie Night Under the Stars (Gym)', '2027-01-22', NULL, 0, '18:00', '20:30', 'TCPC Gymnasium', 'family-night', '["K","1st","2nd","3rd","4th","5th"]', 'Bring blankets and low lawn chairs! Fresh popcorn, pizza slices, and water bottles sold by the 5th Grade Promotion Committee. Admission is free.', 'Carlos Mendez (Events Chair)'),
  ('evt-fifth-grade-camp', '5th Grade Science Camp Parent Info Night', '2027-01-27', NULL, 0, '18:00', '19:00', 'Room 208 (5th Grade Wing)', 'meeting', '["5th"]', 'Overview of packing lists, cabin chaperones, scholarship funding from the PTA, and Q&A with camp directors.', 'Ms. Kowalski & 5th Grade Reps'),
  ('evt-garden-workday', 'Saturday School Garden Cleanup', '2027-01-30', NULL, 0, '09:00', '12:00', 'TCPC Learning Garden', 'volunteer', '["K","1st","2nd","3rd","4th","5th"]', 'Join fellow families to mulch pathways, prep raised beds for spring veggies, and repaint kindergarten planter signs. Donuts and coffee at 9 AM!', 'Hannah Brooks (Garden Coordinator)');

INSERT OR IGNORE INTO signup_forms (id, event_id, title, description, is_open, deadline, slots_json, fields_json, created_at) VALUES
  (
    'form-book-fair',
    'evt-winter-fair',
    'Book Fair Volunteer Sign-Up',
    'We need friendly parents and guardians to help young readers pick books, run the checkout iPads, and serve hot cocoa. Even a 90-minute shift makes a huge difference!',
    1,
    '2026-12-14',
    '[{"id":"slot-bf-setup","label":"Setup & Display Crew","timeRange":"2:15 PM – 3:30 PM","capacity":4},{"id":"slot-bf-cashier","label":"Checkout & Book Helper","timeRange":"3:30 PM – 5:30 PM","capacity":5},{"id":"slot-bf-cocoa","label":"Cocoa & Cookies Station","timeRange":"4:30 PM – 6:30 PM","capacity":3},{"id":"slot-bf-pack","label":"Evening Pack-Up","timeRange":"6:30 PM – 7:30 PM","capacity":4}]',
    '[{"id":"fld-bf-grade","label":"Your Student''s Grade","type":"select","required":true,"options":["Kindergarten","1st Grade","2nd Grade","3rd Grade","4th Grade","5th Grade","Multiple Grades"]},{"id":"fld-bf-phone","label":"Mobile Phone (day-of texting)","type":"phone","required":true,"placeholder":"(555) 234-5678"},{"id":"fld-bf-cleared","label":"I have completed district volunteer clearance this school year","type":"checkbox","required":false},{"id":"fld-bf-notes","label":"Any notes or accessibility needs?","type":"textarea","required":false,"placeholder":"e.g., Bringing a toddler in a stroller, happy to sit at checkout..."}]',
    '2026-11-28T10:00:00Z'
  ),
  (
    'form-teacher-treats',
    'evt-teacher-treats',
    'Staff Cookie & Treat Donations',
    'Sign up to drop off a dozen treats, beverages, or help set up the Teachers Lounge before morning drop-off. Please label any nut-free or gluten-free items!',
    1,
    '2026-12-20',
    '[{"id":"slot-tt-cookies","label":"Donate 2 Dozen Cookies / Bars","timeRange":"Drop off by 8:15 AM","capacity":8},{"id":"slot-tt-savory","label":"Donate Savory Snacks / Fruit","timeRange":"Drop off by 8:15 AM","capacity":4},{"id":"slot-tt-setup","label":"Morning Lounge Setup & Coffee","timeRange":"7:45 AM – 8:45 AM","capacity":3}]',
    '[{"id":"fld-tt-item","label":"What item are you bringing (or how would you like to help)?","type":"text","required":true,"placeholder":"e.g., Snickerdoodles (nut-free) or Fruit Platter"},{"id":"fld-tt-grade","label":"Student''s Grade","type":"select","required":true,"options":["Kindergarten","1st Grade","2nd Grade","3rd Grade","4th Grade","5th Grade"]},{"id":"fld-tt-allergy","label":"Item is nut-free","type":"checkbox","required":false}]',
    '2026-12-01T14:30:00Z'
  ),
  (
    'form-stem-night',
    'evt-stem-night',
    'Family STEM Night RSVP & Volunteer Form',
    'Let us know your family is attending so we order enough circuit kits and engineering supplies—or grab a volunteer station slot!',
    1,
    '2027-01-12',
    '[{"id":"slot-stem-attend","label":"Family Attendee RSVP","timeRange":"5:30 PM – 7:30 PM","capacity":60},{"id":"slot-stem-table","label":"Activity Table Helper (No STEM degree needed!)","timeRange":"5:15 PM – 7:30 PM","capacity":8}]',
    '[{"id":"fld-stem-kids","label":"Number of K5 students attending","type":"number","required":true,"placeholder":"1"},{"id":"fld-stem-grades","label":"Grade level(s)","type":"text","required":true,"placeholder":"e.g., K and 3rd"},{"id":"fld-stem-pizza","label":"Pre-order family pizza combo? ($12 payable at door)","type":"select","required":true,"options":["No thanks","Yes — Cheese Pizza","Yes — Pepperoni Pizza","Yes — Gluten-Free Cheese"]}]',
    '2026-12-05T09:15:00Z'
  );

INSERT OR IGNORE INTO signup_submissions (id, form_id, event_id, slot_id, respondent_name, respondent_email, responses_json, submitted_at) VALUES
  ('sub-1', 'form-book-fair', 'evt-winter-fair', 'slot-bf-setup', 'Rachel Kim', 'rachel.kim@example.com', '{"fld-bf-grade":"2nd Grade","fld-bf-phone":"(555) 310-8821","fld-bf-cleared":true,"fld-bf-notes":"Happy to lift heavy book boxes!"}', '2026-12-03T16:20:00Z'),
  ('sub-2', 'form-book-fair', 'evt-winter-fair', 'slot-bf-cashier', 'Marcus Johnson', 'm.johnson@example.com', '{"fld-bf-grade":"Kindergarten","fld-bf-phone":"(555) 482-1904","fld-bf-cleared":true,"fld-bf-notes":""}', '2026-12-04T09:11:00Z'),
  ('sub-3', 'form-book-fair', 'evt-winter-fair', 'slot-bf-cocoa', 'Elena Morales', 'elena.m@example.com', '{"fld-bf-grade":"4th Grade","fld-bf-phone":"(555) 774-2055","fld-bf-cleared":true,"fld-bf-notes":"Can bring an extra insulated thermos."}', '2026-12-06T19:45:00Z'),
  ('sub-4', 'form-teacher-treats', 'evt-teacher-treats', 'slot-tt-cookies', 'Jordan Patel', 'jordan.patel@example.com', '{"fld-tt-item":"Oatmeal Chocolate Chip Cookies (nut-free)","fld-tt-grade":"1st Grade","fld-tt-allergy":true}', '2026-12-07T11:30:00Z'),
  ('sub-5', 'form-teacher-treats', 'evt-teacher-treats', 'slot-tt-setup', 'Tiffany Chen', 'tiffany.chen@example.com', '{"fld-tt-item":"Setting up coffee urns & table cloths","fld-tt-grade":"3rd Grade","fld-tt-allergy":true}', '2026-12-09T08:05:00Z'),
  ('sub-6', 'form-stem-night', 'evt-stem-night', 'slot-stem-attend', 'Ben & Sarah Wright', 'wrightfamily@example.com', '{"fld-stem-kids":"2","fld-stem-grades":"K and 3rd","fld-stem-pizza":"Yes — Cheese Pizza"}', '2026-12-10T20:15:00Z');

INSERT OR IGNORE INTO finance_transactions (id, date, description, type, category, amount, event_id, payment_method, status, notes) VALUES
  ('txn-1', '2026-09-12', 'Annual PTA Membership Dues (142 Families)', 'income', 'Donations & Grants', 2840.00, NULL, 'Online Portal', 'cleared', '$20 per family membership'),
  ('txn-2', '2026-09-25', 'Fall Spirit Wear T-Shirt & Hoodie Sales', 'income', 'Spirit Wear', 1625.50, NULL, 'Card / Square', 'cleared', NULL),
  ('txn-3', '2026-09-29', 'Spirit Wear Screen Printing Invoice (TCPC Tees)', 'expense', 'Spirit Wear', 940.00, NULL, 'Check', 'cleared', NULL),
  ('txn-4', '2026-10-18', 'Fall Fun Run Pledge Drive Total', 'income', 'Fundraising', 9450.00, NULL, 'Online Portal', 'cleared', 'Exceeded $8,000 target! Includes corporate matching.'),
  ('txn-5', '2026-10-24', 'K5 Classroom Supply Mini-Grants (18 Teachers)', 'expense', 'Classroom Grants', 3600.00, NULL, 'Check', 'cleared', '$200 stipend per classroom teacher'),
  ('txn-6', '2026-11-08', 'Harvest Festival Concession & Ticket Sales', 'income', 'Community Events', 1480.00, NULL, 'Cash', 'cleared', NULL),
  ('txn-7', '2026-11-10', 'Harvest Festival Inflatables, Cider & Pumpkins', 'expense', 'Community Events', 1120.75, NULL, 'Card / Square', 'cleared', NULL),
  ('txn-8', '2026-11-19', 'State PTA Insurance & Annual Accounting Software', 'expense', 'Operations & Supplies', 485.00, NULL, 'Bank Transfer', 'cleared', NULL),
  ('txn-9', '2026-12-02', 'Local Business Sponsorship — Maple Street Dentistry', 'income', 'Fundraising', 1500.00, NULL, 'Check', 'cleared', 'Playground & STEM Fund sponsor'),
  ('txn-10', '2026-12-06', 'STEM Night Robotics Kits & Paper Circuit Supplies', 'expense', 'Student Enrichment', 645.25, 'evt-stem-night', 'Card / Square', 'cleared', NULL),
  ('txn-11', '2026-12-10', 'Winter Book Fair Cocoa, Cups & Table Decor', 'expense', 'Community Events', 185.00, 'evt-winter-fair', 'Card / Square', 'pending', NULL),
  ('txn-12', '2026-12-11', 'Staff Appreciation Coffee Cart Deposit', 'expense', 'Teacher Appreciation', 260.00, 'evt-teacher-treats', 'Card / Square', 'pending', NULL);

INSERT OR IGNORE INTO finance_settings (id, fiscal_year, starting_balance, fundraising_goal, fundraising_goal_label, category_budgets_json) VALUES
  (
    1,
    '2026–2027 School Year',
    6420.00,
    20000.00,
    'Playground Shade & STEM Lab Fund',
    '{"Classroom Grants":4500,"Community Events":3200,"Student Enrichment":3500,"Teacher Appreciation":1800,"Spirit Wear":1200,"Operations & Supplies":900}'
  );

