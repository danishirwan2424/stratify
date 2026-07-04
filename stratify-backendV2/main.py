from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
import time
import math

# Update this import path to point to your new python controller file
from controllers.py_analytics_controller import router as analytics_router

app = FastAPI(title="Stratify AI Analytics Engine")

# 1. Define the exact origins allowed to request data from this server
origins = [
    "http://localhost:5173",  # Vite local development address
    "http://127.0.0.1:5173",
]

# 2. Add the middleware to your FastAPI app instance
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,            # Allows cross-origin data streaming from your React app
    allow_credentials=True,
    allow_methods=["*"],              # Allows standard HTTP verbs like POST, GET, OPTIONS
    allow_headers=["*"],              # Allows authentication or custom headers (e.g., Content-Type)
)


# 🚀 3. CUSTOM HIGH-PRECISION SYSTEM SPEED LOG MIDDLEWARE
@app.middleware("http")
async def log_system_latency_metrics(request: Request, call_next):
    # Capture the exact start moment using monotonic CPU timers
    start_time = time.perf_counter()
    
    # Process the request lifecycle down the router line 
    response = await call_next(request)
    
    # Compute duration in milliseconds
    process_duration_ms = (time.perf_counter() - start_time) * 1000

    # Format visual latency indicator anchors based on code execution speeds
    if process_duration_ms < 10.0:
        performance_tag = "⚡ [ULTRA FAST]"
        color_code = "\033[92m"  # Green
    elif process_duration_ms < 100.0:
        performance_tag = "✨ [OPTIMAL]"
        color_code = "\033[94m"  # Blue
    else:
        performance_tag = "🐢 [COMPUTATION HEAVY]"
        color_code = "\033[93m"  # Yellow

    reset_color = "\033[0m"

    # Print structural terminal diagnostics report banner
    print(
        f"\n{color_code}┌── STRATIFY TELEMETRY SYSTEM LOG ───────────────────────{reset_color}\n"
        f"│ 🌐 Method/Path : {request.method} {request.url.path}\n"
        f"│ 🛠️  Status Code : {response.status_code}\n"
        f"│ ⏱️  Engine Speed: {process_duration_ms:.2f} ms\n"
        f"│ 🚦 Rating      : {performance_tag}\n"
        f"{color_code}└────────────────────────────────────────────────────────{reset_color}\n"
    )
    
    return response


@app.get("/")
def read_root():
    return {"status": "healthy", "service": "Python ML Engine Coexisting with Node.js"}

app.include_router(analytics_router)

# 4. Optional: standard block to run the engine directly using python main.py
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)