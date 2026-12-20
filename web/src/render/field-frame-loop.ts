// Presentation only. The observer supplies cached observations, never a Core
// advance/refresh callback. No catch-up draws after a late or suspended frame.
type AnimationHost=Pick<Window,'requestAnimationFrame'|'cancelAnimationFrame'>;

export class FieldFrameLoop {
  private pending:number|null=null;
  private due=0;
  private readonly step=1000/30;
  private disposed=false;

  constructor(private active:()=>boolean,private draw:()=>void,private host:AnimationHost=window){}

  // A normal draw (snapshot, resize, camera or focus change) starts the loop.
  // Re-entry from the draw callback must not queue a second animation.
  wake(){
    if(this.disposed||this.pending!==null||!this.active())return;
    this.pending=this.host.requestAnimationFrame(this.tick);
  }
  private tick=(now:number)=>{
    if(this.disposed)return;
    if(!this.active()){
      this.pending=null;
      this.due=0;
      return;
    }
    // Keep the fractional deadline on 60, 90, 120 and 144 Hz displays.
    // Rounding every gap to whole vsyncs would otherwise halve some rates.
    if(this.due===0)this.due=now;
    if(now+.5>=this.due){
      this.due=(now-this.due>this.step*.75?now:this.due)+this.step;
      this.draw();
    }
    this.pending=null;
    this.wake();
  };
  dispose(){
    this.disposed=true;
    if(this.pending!==null)this.host.cancelAnimationFrame(this.pending);
    this.pending=null;
  }
}
