import React, { useMemo, useRef, useState } from 'react';
import { Image, Linking, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import MapView, { Circle, Marker } from 'react-native-maps';
import { type Pool } from '@byoo/contracts';
import { useByoo } from '@/lib/state';
import { Chip, T, row } from './ui';
// The basemap can be bright even when the app uses dark mode.
const mapInk = '#25262c';
const mapCoverage = 'rgba(75,82,99,.12)';
const quietMap = [
  { elementType: 'geometry', stylers: [{ saturation: -75 }, { lightness: 12 }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
];
type Point={lat:number;lng:number};
function projected(p:Point,z:number) {
  const scale=256*2**z, radians=p.lat*Math.PI/180;
  return { x:(p.lng+180)/360*scale,y:(1-Math.log(Math.tan(radians)+1/Math.cos(radians))/Math.PI)/2*scale };
}
function unproject(x:number,y:number,z:number):Point {const n=256*2**z;return {lng:x/n*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI};}
function RasterMap({center,pools,radius,onSelect}: {center:Point;pools:Pool[];radius:number;onSelect:(p:Pool)=>void}) {
  const {colors}=useByoo();
  const [width,setWidth]=useState(320),[zoom,setZoom]=useState(13),[position,setPosition]=useState(center);
  const height=295, p=projected(position,zoom),left=p.x-width/2,top=p.y-height/2;
  const [drag,setDrag]=useState({x:0,y:0});
  const pan=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponder:(_e,g)=>Math.abs(g.dx)+Math.abs(g.dy)>6,
    onPanResponderMove:(_e,g)=>setDrag({x:g.dx,y:g.dy}),
    onPanResponderRelease:(_e,g)=>{setPosition(unproject(p.x-g.dx,p.y-g.dy,zoom));setDrag({x:0,y:0});},
    onPanResponderTerminate:()=>setDrag({x:0,y:0}),
  }),[p.x,p.y,zoom]);
  const tiles:React.ReactNode[]=[];
  for(let x=Math.floor(left/256);x<=Math.floor((left+width)/256);x++)for(let y=Math.floor(top/256);y<=Math.floor((top+height)/256);y++){
    const template=process.env.EXPO_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const uri=template.replace('{z}',String(zoom)).replace('{x}',String(x)).replace('{y}',String(y));
    tiles.push(<Image key={uri} source={{uri,headers:{'User-Agent':'ByooAndroid/1.0 (pk.byoo.mobile)'}}} style={{position:'absolute',width:256,height:256,left:x*256-left,top:y*256-top}}/>);
  }
  const centrePx=projected(center,zoom),r=radius*1000/(156543.03392*Math.cos(center.lat*Math.PI/180)/2**zoom);
  return <View style={{gap:8}}><View onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{height,backgroundColor:colors.elevated,overflow:'hidden',borderRadius:17}} {...pan.panHandlers}>
    <View style={{position:'absolute',inset:0,transform:[{translateX:drag.x},{translateY:drag.y}]}}>{tiles}
      <View pointerEvents="none" style={{position:'absolute',width:2*r,height:2*r,borderRadius:r,borderWidth:1.5,borderColor:mapInk,backgroundColor:mapCoverage,left:centrePx.x-left-r,top:centrePx.y-top-r}}/>
      {pools.map(pool=>{
        const xy=projected(pool,zoom);
        const ratio=Math.round(100*pool.currentQuantity/pool.targetMoq);
        return <Pressable key={pool.id} accessibilityRole="button" accessibilityLabel={`${pool.product.name}, ${ratio}% pledged`} onPress={()=>onSelect(pool)}
          style={({ pressed })=>[styles.pinTouch,{left:xy.x-left-24,top:xy.y-top-24,opacity:pressed?.72:1}]}>
          <View style={styles.pin}><T kind="mono" color="#fff" style={styles.pinText}>{ratio}%</T></View>
        </Pressable>;
      })}
    </View>
    <Pressable accessibilityRole="link" onPress={()=>void Linking.openURL('https://www.openstreetmap.org/copyright')} style={{position:'absolute',right:0,bottom:0,backgroundColor:'white',paddingHorizontal:5}}><T style={{fontSize:11,color:'#191817'}}>© OpenStreetMap contributors</T></Pressable>
  </View><View style={[row,{flexWrap:'wrap'}]}><Chip label="Zoom in" onPress={()=>setZoom(z=>Math.min(z+1,17))}/><Chip label="Zoom out" onPress={()=>setZoom(z=>Math.max(z-1,10))}/><Chip label="Recenter" onPress={()=>setPosition(center)}/></View></View>;
}
export function PoolMap(props: {center:Point;pools:Pool[];radius:number;onSelect:(p:Pool)=>void}) {
  const nativeMap=useRef<MapView>(null);
  const {reduced}=useByoo();
  if(!Constants.expoConfig?.extra?.mapsConfigured) return <RasterMap key={props.center.lat+','+props.center.lng} {...props}/>;
  const coord={latitude:props.center.lat,longitude:props.center.lng};
  return <View style={styles.nativeFrame}>
    <MapView ref={nativeMap} key={coord.latitude+','+coord.longitude} style={styles.nativeMap} customMapStyle={quietMap}
      moveOnMarkerPress={false} initialRegion={{...coord,latitudeDelta:.07,longitudeDelta:.07}}>
      <Circle center={coord} radius={props.radius*1000} fillColor={mapCoverage} strokeColor={mapInk}/>
      {props.pools.map(pool=>{
        const point={latitude:pool.lat,longitude:pool.lng};
        return <Marker key={pool.id} coordinate={point} title={pool.product.name} pinColor={mapInk} onPress={()=>{
          if(reduced) nativeMap.current?.setCamera({center:point});
          else nativeMap.current?.animateCamera({center:point},{duration:280});
          props.onSelect(pool);
        }}/>;
      })}
    </MapView>
  </View>;
}

const styles=StyleSheet.create({
  pinTouch:{position:'absolute',width:48,height:48,alignItems:'center',justifyContent:'center'},
  pin:{minWidth:42,paddingHorizontal:5,paddingVertical:4,alignItems:'center',borderRadius:8,backgroundColor:mapInk,borderColor:'#fff',borderWidth:1},
  pinText:{fontSize:10,lineHeight:16},
  nativeFrame:{height:310,borderRadius:18,overflow:'hidden'},
  nativeMap:{flex:1},
});
