from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware  # 1. Import the built-in CORS middleware
# Update this import path to point to your new python controller file
from controllers.py_analytics_controller import router as analytics_router

app = FastAPI(title="Stratify AI Analytics Engine")

# 2. Define the exact origins allowed to request data from this server
origins = [
    "http://localhost:5173",  # Vite local development address
    "http://127.0.0.1:5173",
]

# 3. Add the middleware to your FastAPI app instance instance
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,            # Allows cross-origin data streaming from your React app
    allow_credentials=True,
    allow_methods=["*"],              # Allows standard HTTP verbs like POST, GET, OPTIONS
    allow_headers=["*"],              # Allows authentication or custom headers (e.g., Content-Type)
)

@app.get("/")
def read_root():
    return {"status": "healthy", "service": "Python ML Engine Coexisting with Node.js"}

app.include_router(analytics_router)

# 4. Optional: standard block to run the engine directly using python main.py
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)