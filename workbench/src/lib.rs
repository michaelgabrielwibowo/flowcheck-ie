#![deny(unsafe_op_in_unsafe_fn)]
//! Shared Rust models for the native CLI and browser WebAssembly.
pub const LIMIT: usize = 32;
pub const INVALID: i32 = -1;
pub const CYCLE: i32 = -2;
pub const PRECEDENCE: i32 = 1;
pub const OVERLAP: i32 = 2;
#[derive(Copy, Clone, Debug, Default)]
pub struct Step {
    pub resource: u32,
    pub duration: u32,
    pub start: u32,
    pub after: u32,
}
#[derive(Debug, PartialEq)]
pub struct Report {
    pub lower_bound: u64,
    pub conflicts: Vec<(i32, usize, usize)>,
}
pub fn inspect(steps: &[Step]) -> Result<Report, i32> {
    let n = steps.len();
    if !(1..=LIMIT).contains(&n) { return Err(INVALID); }
    let allowed = if n == LIMIT { u32::MAX } else { (1u32 << n) - 1 };
    if steps.iter().any(|s| s.resource >= 32 || s.duration == 0 || s.duration > 1_000_000 ||
                           s.start > 1_000_000 || s.after & !allowed != 0) {
        return Err(INVALID);
    }
    let mut done = 0u32;
    let mut finish = [0u64; LIMIT];
    while done != allowed {
        let mut changed = false;
        for (i, s) in steps.iter().enumerate() {
            if done & (1<<i) != 0 || s.after & !done != 0 { continue; }
            finish[i] = (0..n).filter(|&j| s.after & (1<<j) != 0)
                .map(|j| finish[j]).max().unwrap_or_default() + u64::from(s.duration);
            done |= 1<<i;
            changed = true;
        }
        if !changed { return Err(CYCLE); }
    }
    let mut conflicts = Vec::new();
    let end = |s: &Step| u64::from(s.start) + u64::from(s.duration);
    for (i, s) in steps.iter().enumerate() {
        for (j, p) in steps.iter().enumerate() {
            if s.after & (1<<j) != 0 && end(p) > u64::from(s.start) {
                conflicts.push((PRECEDENCE,i,j));
            }
            if j<i && s.resource==p.resource &&
                u64::from(s.start.max(p.start)) < end(s).min(end(p)) {
                conflicts.push((OVERLAP,i,j));
            }
        }
    }
    Ok(Report { lower_bound:finish[..n].iter().copied().max().unwrap_or_default(), conflicts })
}

// Unit codes are part of the stable v1 ABI. Unit family must match the argument.
#[derive(Clone, Copy, PartialEq)]
enum Dim { Length, Force, Pressure, Inertia, Voltage, Resistance, Density, Acceleration, Mass, HeatCapacity, TemperatureDelta }
fn to_si(x:f64, unit:u32, expected:Dim)->Option<f64>{
    use Dim::*;
    let (dimension,factor)=match unit{
        0=>(Length,1.), 1=>(Length,0.001), 2=>(Length,0.01),
        10=>(Force,1.), 11=>(Force,1e3),
        20=>(Pressure,1.), 21=>(Pressure,1e6), 22=>(Pressure,1e9),
        30=>(Inertia,1.), 31=>(Inertia,1e-12),
        40=>(Voltage,1.), 41=>(Voltage,0.001),
        50=>(Resistance,1.), 51=>(Resistance,1e3),
        60=>(Density,1.), 61=>(Density,1e3), 70=>(Acceleration,1.),
        80=>(Mass,1.), 81=>(Mass,0.001),
        90=>(HeatCapacity,1.), 91=>(HeatCapacity,1e3),
        100|101=>(TemperatureDelta,1.), 102=>(TemperatureDelta,5./9.),
        _=>return None,
    };
    let y=x*factor;
    if dimension==expected && y.is_finite() && y.abs()<=1e12 && (y==0. || y.abs()>=1e-18) { Some(y) } else { None }
}

pub fn evaluate(lab:u32, v:&[(f64,u32)]) -> Option<[f64;3]> {
    use Dim::*;
    let cv = |i:usize, d| { let (x,u)=*v.get(i)?; to_si(x,u,d) };
    let out = match (lab,v.len()) {
        (1,4)=>{
            let (f,l,e,i)=(cv(0,Force)?,cv(1,Length)?,cv(2,Pressure)?,cv(3,Inertia)?);
            if f<0. || l<=0. || e<=0. || i<=0. { return None; }
            let def=f*l*l*l/(3.*e*i);
            [def, f*l, def/l]
        },
        (2,3)=>{
            let (v,r1,r2)=(cv(0,Voltage)?,cv(1,Resistance)?,cv(2,Resistance)?);
            if r1<=0. || r2<=0. { return None; }
            let a=v/(r1+r2);
            [a*r2,a,v*a]
        },
        (3,3)=>{
            let (rho,g,h)=(cv(0,Density)?,cv(1,Acceleration)?,cv(2,Length)?);
            if rho<=0. || g<=0. || h<0. { return None; }
            [rho*g*h,rho*g,0.]
        },
        (4,3)=>{
            let (m,c,t)=(cv(0,Mass)?,cv(1,HeatCapacity)?,cv(2,TemperatureDelta)?);
            if m<=0. || c<=0. { return None; }
            [m*c*t,m*c,0.]
        },
        (5,4)=>{
            let (f,a_u,area_side,e)=(cv(0,Force)?,cv(1,Length)?,cv(2,Length)?,cv(3,Pressure)?);
            if a_u<=0. || area_side<=0. || e<=0. { return None; }
            let stress=f/(a_u*area_side);
            [stress,stress/e, a_u*area_side]
        },
        _=>return None,
    };
    out.into_iter().all(f64::is_finite).then_some(out)
}

#[no_mangle]
pub extern "C" fn lab_value(lab:u32, field:u32, a:f64, ua:u32, b:f64, ub:u32,
                              c:f64, uc:u32, d:f64, ud:u32)->f64 {
    let v=[(a,ua),(b,ub),(c,uc),(d,ud)];
    let len=if lab==1 || lab==5 {4} else {3};
    evaluate(lab,&v[..len]).and_then(|r|r.get(field as usize).copied()).unwrap_or(f64::NAN)
}

use std::cell::RefCell;
#[derive(Default)]
struct Exchange { n:usize, steps:[Step;LIMIT], received:u32, report:Option<Report> }
thread_local! { static EXCHANGE: RefCell<Exchange> = RefCell::new(Exchange::default()); }
#[no_mangle]
pub extern "C" fn schedule_reset(n:u32)->i32{
    EXCHANGE.with(|e|*e.borrow_mut()=Exchange::default());
    if n==0 || n>LIMIT as u32 { return INVALID; }
    EXCHANGE.with(|e|e.borrow_mut().n=n as usize);
    0
}
#[no_mangle]
pub extern "C" fn schedule_step(i:u32, resource:u32, duration:u32, start:u32, after:u32)->i32{
    EXCHANGE.with(|e|{
        let mut e=e.borrow_mut();
        e.report=None;
        if i as usize>=e.n { return INVALID; }
        e.steps[i as usize]=Step{resource,duration,start,after};
        e.received |= 1<<i;
        0
    })
}
#[no_mangle]
pub extern "C" fn schedule_run()->i32{
    EXCHANGE.with(|e|{
        let mut e=e.borrow_mut();
        e.report=None;
        if e.n==0 || e.received.count_ones()!=e.n as u32 { return INVALID; }
        match inspect(&e.steps[..e.n]){
            Ok(r)=>{let n=r.conflicts.len() as i32;e.report=Some(r);n},
            Err(code)=>code
        }
    })
}
#[no_mangle]
pub extern "C" fn schedule_result(i:u32, field:u32)->i32{
    EXCHANGE.with(|e|{
        let e=e.borrow();
        let Some(r)=&e.report else {return INVALID;};
        if field==3 { return r.lower_bound as i32; }
        let Some(&(kind,a,b))=r.conflicts.get(i as usize) else { return INVALID; };
        match field {0=>kind,1=>a as i32,2=>b as i32,_=>INVALID}
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn close(x:f64,y:f64){ assert!((x-y).abs()<=1e-12*(1.+y.abs()),"{x} != {y}"); }
    #[test] fn beam_laws(){
        let r=evaluate(1,&[(1.,11),(2.,0),(200.,22),(8e6,31)]).unwrap();
        close(r[0],1./600.);close(r[1],2000.);
        let doubled=evaluate(1,&[(1.,11),(4.,0),(200.,22),(8e6,31)]).unwrap();
        close(doubled[0],8.*r[0]);
    }
    #[test] fn kirchhoff_and_passive_power(){
        for v in [-12.,0.,5.,24.] { for a in [1.,3.,1000.] { for b in [2.,4.,2000.] {
            let [vout,i,p]=evaluate(2,&[(v,40),(a,50),(b,50)]).unwrap();
            close(i*a+vout,v);close(vout,i*b);close(p,i*i*(a+b));
            assert!(p>=0. && vout.abs()<=v.abs());
        }}}
    }
    #[test] fn other_laws_and_conversion(){
        let p=evaluate(3,&[(1.,61),(9.81,70),(200.,2)]).unwrap();
        close(p[0],19620.); close(p[0],2.*p[1]);
        let q=evaluate(4,&[(500.,81),(4.18,91),(-18.,102)]).unwrap();
        close(q[0],-20900.); close(q[1],2090.);
        let x=evaluate(5,&[(2.,11),(10.,1),(20.,1),(200.,22)]).unwrap();
        close(x[0],10e6);close(x[1],0.00005);
    }
    #[test] fn rejects_wrong_units_and_invalid_physics(){
        assert!(evaluate(2,&[(5.,10),(1.,51),(2.,51)]).is_none());
        assert!(evaluate(2,&[(5.,40),(0.,51),(2.,51)]).is_none());
        assert!(evaluate(3,&[(1.,61),(9.81,70),(-2.,0)]).is_none());
        assert!(evaluate(4,&[(1.,80),(1.,91),(f64::INFINITY,100)]).is_none());
        assert!(evaluate(1,&[(1.,11),(2.,0),(200.,22),(0.,31)]).is_none());
    }
    #[test] fn all_four_node_graphs(){
        let mut edges=Vec::new();
        for i in 0..4 {for j in 0..4 {if i!=j{edges.push((i,j));}}}
        for mask in 0..4096{
            let mut steps=[Step{duration:1,..Step::default()};4];
            let mut reach=[[false;4];4];
            for (b,&(i,j)) in edges.iter().enumerate(){if mask&(1<<b)!=0 {
                reach[i][j]=true;steps[j].after|=1<<i;
            }}
            for k in 0..4 {for i in 0..4 {for j in 0..4{
                reach[i][j] |= reach[i][k] && reach[k][j];
            }}}
            let cyclic=(0..4).any(|i|reach[i][i]);
            assert_eq!(inspect(&steps)==Err(CYCLE),cyclic,"graph {mask}");
        }
    }
    #[test] fn half_open_intervals_and_exact_conflicts(){
        let mut steps=[Step{resource:0,duration:2,start:0,after:0},Step{resource:0,duration:2,start:2,after:1}];
        let r=inspect(&steps).unwrap(); assert_eq!(r.lower_bound,4); assert!(r.conflicts.is_empty());
        steps[1].start=1;
        assert_eq!(inspect(&steps).unwrap().conflicts,vec![(PRECEDENCE,1,0),(OVERLAP,1,0)]);
    }
    #[test] fn ffi_disallows_missing_and_stale_steps(){
        assert_eq!(schedule_reset(2),0); assert_eq!(schedule_run(),INVALID);
        assert_eq!(schedule_step(0,0,1,0,0),0);assert_eq!(schedule_step(1,1,1,1,1),0);
        assert_eq!(schedule_run(),0);assert_eq!(schedule_result(0,3),2);
        assert_eq!(schedule_step(1,1,1,1,4),0);assert_eq!(schedule_result(0,3),INVALID);
        assert_eq!(schedule_run(),INVALID);assert_eq!(schedule_reset(33),INVALID);
    }
}

pub mod scene;
