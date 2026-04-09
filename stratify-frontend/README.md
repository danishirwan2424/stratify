# StratifyProject

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![React](https://img.shields.io/badge/frontend-React-61dafb?logo=react)
![Node.js](https://img.shields.io/badge/backend-Node.js-339933?logo=node.js)
![Tailwind](https://img.shields.io/badge/styling-TailwindCSS-06b6d4?logo=tailwindcss)

StratifyProject is a full-stack web application featuring a modern React frontend and a robust Node.js backend. It includes a comprehensive authentication system with Google OAuth integration.

---

## 📁 Folder Structure

```text
StratifyProject/
├── stratify-frontend/    # React + Tailwind CSS
└── stratify-backend/     # Node.js + Express API

---

## Getting Started

1. Prerequisites
Node.js (v14.x or higher)

npm or yarn

Google Cloud Console account (for OAuth)

2. Frontend Setup
cd stratify-frontend
npm install
npm start
The UI will be available at http://localhost:3000/

3. Backend Setup
cd stratify-backend
npm install
npm run dev
The API will be available at http://localhost:5000

🔐 Google OAuth Configuration
To enable Google Login, you must configure your environment variables:

Go to the Google Cloud Console.

Create a project and navigate to APIs & Services > Credentials.

Create an OAuth 2.0 Client ID.

Set Authorized JavaScript origins to http://localhost:3000.

Set Authorized redirect URIs to http://localhost:5000/auth/google/callback.

Create a .env file in the stratify-backend folder:
GOOGLE_CLIENT_ID=your_client_id_here
GOOGLE_CLIENT_SECRET=your_client_secret_here
SESSION_SECRET=your_random_secret_key


🛠 Features
Modern UI: Built with Tailwind CSS for high performance and responsiveness.

Secure Auth: Integration with Google OAuth 2.0 and session-based management.

API Architecture: Clean Express.js routing and middleware implementation.

Gradients & Animations: Polished user interface with modern design trends.


🌿 Git Branching Strategy
We use a feature-branch workflow to keep the main branch stable:

main: Production-ready code only.

feature/: New development (e.g., feature/login-page).
git checkout -b feature/your-feature-name


🤝 Contributing
Fork the Project

Create your Feature Branch (git checkout -b feature/AmazingFeature)

Commit your Changes (git commit -m 'Add some AmazingFeature')

Push to the Branch (git push origin feature/AmazingFeature)

Open a Pull Request


📄 License
Distributed under the MIT License. See LICENSE for more information.