"""Internal optional CPU image service. No host port, uploads or prompt history."""
from contextlib import asynccontextmanager
from io import BytesIO
from threading import Lock
import base64
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

@asynccontextmanager
async def lifespan(app):
    from diffusers import StableDiffusionPipeline
    pipe = StableDiffusionPipeline.from_pretrained(
        "stable-diffusion-v1-5/stable-diffusion-v1-5", use_safetensors=True
    )
    if pipe.safety_checker is None:
        raise RuntimeError("Expected a pipeline with an image safety checker")
    pipe.enable_attention_slicing()
    pipe.set_progress_bar_config(disable=True)
    app.state.pipe = pipe
    yield

app = FastAPI(lifespan=lifespan)
gate = Lock()

class Prompt(BaseModel):
    prompt: str = Field(min_length=1, max_length=900)

@app.post("/sdapi/v1/txt2img")
def draw(item: Prompt):
    if not gate.acquire(False):
        raise HTTPException(429, "Model busy")
    try:
        result = app.state.pipe(item.prompt, width=640, height=360, num_inference_steps=16)
        if not result.nsfw_content_detected or any(result.nsfw_content_detected):
            raise HTTPException(422, "Image unavailable")
        out = BytesIO()
        result.images[0].save(out, format="PNG")
        return {"images": [base64.b64encode(out.getvalue()).decode("ascii")]}
    finally:
        gate.release()
