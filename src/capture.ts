import {canvas} from './browser-media.js';
import {maxPixels} from './contracts.js';

export async function captureFrame():Promise<Blob> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Screen capture is unavailable. Import or paste an image.');
  }
  return frameFrom(()=>navigator.mediaDevices.getDisplayMedia({video:{frameRate:5},audio:false}));
}

export async function captureSelectedStream(token:string):Promise<Blob> {
  // Chromium desktopCapture uses vendor-specific constraints with the chooser token.
  const video={mandatory:{chromeMediaSource:'desktop',chromeMediaSourceId:token}};
  return frameFrom(()=>new Promise<MediaStream>((resolve,reject)=>{
    let expired=false;
    const timer=setTimeout(()=>{expired=true;reject(new Error('The capture stream timed out.'));},10_000);
    void navigator.mediaDevices.getUserMedia({audio:false,video:video as MediaTrackConstraints}).then(stream=>{
      clearTimeout(timer);
      if(expired) stream.getTracks().forEach(track=>track.stop());
      else resolve(stream);
    },error=>{clearTimeout(timer);reject(error);});
  }));
}

async function frameFrom(open:()=>Promise<MediaStream>):Promise<Blob> {
  const video = document.createElement('video');
  let stream:MediaStream|undefined;
  let frameCallback:number|undefined;
  let timeout:ReturnType<typeof setTimeout>|undefined;
  try {
    stream = await open();
    video.muted = true;
    video.srcObject = stream;
    const ready = new Promise<void>(resolve=>{frameCallback=video.requestVideoFrameCallback(()=>resolve());});
    const deadline = new Promise<never>((_,reject)=>{
      timeout=setTimeout(()=>reject(new Error('No capture frame arrived. Try again or import a file.')),5000);
    });
    await Promise.race([Promise.all([video.play(),ready]),deadline]);
    const {videoWidth:width,videoHeight:height} = video;
    if (!width || !height || width*height>maxPixels) {
      throw new Error('Capture dimensions are unsupported. Choose a smaller window.');
    }
    const frame = canvas(width,height);
    const context = frame.getContext('2d');
    if (!context) throw new Error('Could not open the capture canvas.');
    context.drawImage(video,0,0);
    stream.getTracks().forEach(track=>track.stop());
    return await new Promise<Blob>((resolve,reject)=>{
      frame.toBlob(image=>image ? resolve(image) : reject(new Error('The frame could not be encoded.')),'image/png');
    });
  } catch (error) {
    if (error instanceof DOMException && error.name==='NotAllowedError') {
      throw new Error('Capture cancelled or permission denied. You can import or paste an image.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    if (frameCallback!==undefined) video.cancelVideoFrameCallback(frameCallback);
    stream?.getTracks().forEach(track=>{if (track.readyState!=='ended') track.stop();});
    video.srcObject=null;
  }
}
