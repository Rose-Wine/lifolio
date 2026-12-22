import React,{useState} from 'react'
import {countPercent,countLabel,stepCount} from './progress.js'
import './progress.css'

export function useProgress(item){
  const [counting,setCounting]=useState(!!item.countTotal)
  const [percent,setPercent]=useState(item.progress??0)
  const [total,setTotal]=useState(item.countTotal??'')
  const [count,setCount]=useState(item.count??0)
  const [unit,setUnit]=useState(item.unit??'')
  const progress=counting?countPercent(Number(count),Number(total)):Number(percent)
  const values={progress,countTotal:counting?Number(total):null,count:counting?Number(count):null,unit:counting?unit.trim():''}
  function toggle(){
    if(counting)setCount(progress===100?Math.max(0,Number(total)-1):total)
    else setPercent(progress===100?0:100)
  }
  const fields=<div className="progressFields">
    <label>Track progress by
      <select value={counting?'count':'percent'} onChange={e=>{
        if(counting)setPercent(progress)
        setCounting(e.target.value==='count')
      }}>
        <option value="percent">Percentage</option>
        <option value="count">Count toward a total</option>
      </select>
    </label>
    {counting?<>
      <div className="line">
        <label>Total<input required type="number" min="1" max="999999999" step="1" value={total} placeholder="112" onChange={e=>setTotal(e.target.value)}/></label>
        <label>Completed<input required type="number" min="0" max={total||undefined} step="1" value={count} onChange={e=>setCount(e.target.value)}/></label>
      </div>
      <label>Unit (optional)<input value={unit} maxLength={24} placeholder="videos, pages, lessons…" onChange={e=>setUnit(e.target.value)}/></label>
      {Number(total)>0&&count!==''&&Number(count)>=0&&Number(count)<=Number(total)&&
        <div className="progress"><progress max={total} value={count}/><small>{progress}%</small></div>}
    </>:<label>Progress (%)<input type="number" min="0" max="100" step="0.1" required value={percent} onChange={e=>setPercent(e.target.value)}/></label>}
  </div>
  return {fields,values,toggle}
}

export function Counter({item,today,save}){
  const future=item.type==='Milestone'&&item.start>today&&item.count+1===item.countTotal
  return <div className="countControls">
    <button type="button" aria-label={'Subtract one from '+item.title} disabled={item.count===0} onClick={()=>save(stepCount(item,-1,today))}>−1</button>
    <span aria-live="polite">{countLabel(item)}</span>
    <button type="button" aria-label={'Add one to '+item.title} title={future?'Completion cannot precede the start date':undefined}
      disabled={item.count===item.countTotal||future} onClick={()=>save(stepCount(item,1,today))}>+1</button>
  </div>
}
