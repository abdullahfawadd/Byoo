import { useCallback,useEffect,useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
import { io } from 'socket.io-client';
import { apiBase } from './api';

export function useLivePool(poolId:string|undefined, refresh:()=>void) {
  const latest=useRef(refresh);
  useEffect(()=>{latest.current=refresh;},[refresh]);
  useFocusEffect(useCallback(()=>{
    if(!poolId || !apiBase) return;
    const socket=io(apiBase.replace(/\/v1$/,''),{transports:['websocket'],autoConnect:false});
    let timer:ReturnType<typeof setTimeout>|undefined;
    const sync=()=>{clearTimeout(timer);timer=setTimeout(()=>latest.current(),120);};
    socket.on('connect',()=>{socket.emit('pool:subscribe',{poolId});sync();});
    socket.on('pool:update',sync);
    if(AppState.currentState==='active')socket.connect();
    const sub=AppState.addEventListener('change',state=>{if(state==='active')socket.connect();else socket.disconnect();});
    return ()=>{clearTimeout(timer);sub.remove();socket.emit('pool:unsubscribe',{poolId});socket.disconnect();};
  },[poolId]));
}
