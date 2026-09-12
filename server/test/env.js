// Trebuie importat primul: configurația citește process.env la momentul importului.
process.env.NODE_ENV = 'test'
process.env.DATABASE_FILE = ':memory:'
process.env.JWT_SECRET = 'test-secret-pentru-teste'
process.env.ADMIN_EMAILS = 'sef@test.ro'
