# Stratify Project

Stratify is a fullstack Business Intelligence (BI) web application that allows users to upload datasets, generate dashboards, and get AI-powered insights automatically.

## 📁 Project Structure
stratify-frontend → React + TypeScript frontend 
stratify-backend → FastAPI backend (Python)

## 🚀 Tech Stack
- Frontend: React
- Backend: Node.js, Express
- Database: PostgreSQL
- Charts: Recharts

## Setup Instructions
### 1. Clone the repository
git clone https://github.com/danishirwan2424/stratify.git
cd stratifyproject

### 2. Clone the repository
cd stratify-frontend
npm install
npm run dev
Frontend runs on:
http://localhost:5173

### 3. Clone the repository
cd stratify-backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
Backend runs on:
http://127.0.0.1:8000

## 🔐 Environment Variables
Create .env files inside:

- stratify-frontend
- stratify-backend

Example backend .env:
DATABASE_URL=postgresql://user:password@localhost:5432/stratify_db

## ✨ Features
- Upload Excel datasets
- Auto-generate dashboards
- AI-powered insights
- Smart chart recommendations
- Interactive drag-and-drop dashboard
- Data table viewer

## ⚙️ Setup
### FrontEnd
cd stratify-frontend
npm run dev

## 🔗 BackEnd 
cd stratify-backend
node server.js

## 🔗 BackEnd 
cd stratify-backend
uvicorn main:app --reload --port 8000

 ## 🔐 Environment Variables
Create `.env` files in both frontend and backend.

## 📌 Author
Danish Irwan