CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, phone TEXT, salt TEXT, hash TEXT, role TEXT DEFAULT 'user', verified INTEGER DEFAULT 0, fails INTEGER DEFAULT 0, locked INTEGER DEFAULT 0);
CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
CREATE TABLE ads(id INTEGER PRIMARY KEY, uid INTEGER, title TEXT, description TEXT, category TEXT, district TEXT, price INTEGER, media TEXT, status TEXT DEFAULT 'pending', featured INTEGER DEFAULT 0, created INTEGER, expires INTEGER);
CREATE TABLE reports(id INTEGER PRIMARY KEY, ad INTEGER, reason TEXT, created INTEGER);
