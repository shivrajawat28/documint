# DocuMint

DocuMint is now a full local SaaS-style document automation system with:

- a React frontend at the project root
- a FastAPI backend in [backend/README.md](/Users/shivrajawat/Downloads/ddocoud/backend/README.md)
- admin-managed DOCX templates with placeholder extraction
- background AI extraction, validation, and RAG processing
- workflow approvals, comments, timelines, and rollbackable version history
- AI suggestions for missing clauses, cost optimization, and improvement tips

## Quick start

1. Create a root `.env` file from [.env.example](/Users/shivrajawat/Downloads/ddocoud/.env.example).

```bash
cp .env.example .env
```

2. Install frontend dependencies.

```bash
npm install
```

3. Create a Python virtual environment and install backend dependencies.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

4. Start the backend.

```bash
uvicorn backend.main:app --reload
```

5. In a second terminal, start the frontend.

```bash
npm run dev
```

6. Open the app at `http://127.0.0.1:5173`.

## Verification

Backend tests:

```bash
pytest backend/tests -q
```

Frontend production build:

```bash
npm run build
```
# documint_SA_StackOverflowed
