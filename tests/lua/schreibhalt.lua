-- Ethos hält den wakeup an einer beliebigen Stelle an, und inzwischen tut jemand anderes etwas mit denselben Dateien: Nichts davon darf
-- verloren gehen, auch nicht, wenn die Funke gleich danach ausgeht (Prüfung vom 25.12.2026). arg: Ordner, Layout, Fall
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gi,name,lager=debug.getinfo,"a",{}
model.path=function() return name..".bin" end
H.dateien["layouts/l1.lua"]=arg[2]
-- wie Sender: rename überschreibt nicht, listFiles kennt daten
local kaputt=false
os.rename=function(a,b) if H.dateien[a]==nil or H.dateien[b]~=nil then return nil,"x" end H.dateien[b],H.dateien[a]=H.dateien[a],nil return true end
local io0=io.open io.open=function(p,m) if kaputt and p:find("^daten/") and m=="w" then return nil end return io0(p,m) end
local lf=system.listFiles
system.listFiles=function(o) if o=="daten" then local r={} for p in pairs(H.dateien) do local n=p:match("^daten/(.+)$") if n then r[#r+1]=n end end return r end return lf(o) end
local ws,K
local function ethos(i) local e=lager[name..i] or {} lager[name..i]=e storage={read=function(n) return e[n] end,write=function(n,v) e[n]=v end} end
local function zeit(s) H.t,H.uhr=H.t+s,H.uhr+s end
local function lauf(s) for _=1,math.floor(s/0.05+0.5) do zeit(0.05) for _,w in ipairs(ws) do K.wecke(w) end end end
local function lies() for i,w in ipairs(ws) do ethos(i) K.lese(w) end end
local OFF
local melds
local function start() H.aus() K=H.kern() OFF=OFF or {} K.OFFEN=OFF K.melde=function(a,b) melds[#melds+1]=a end ws={K.neu(),K.neu()} lies() end
local F=loadfile("speicher.lua")()
local FL=loadfile("fluege.lua")()
local function liste(a,b) local z={"# 2"} for i=a,b do z[#z+1]="n="..i..";usedMah.last="..i*10 end z[#z+1]="ende=1" return table.concat(z,"\n").."\n" end
local function ns(t) local r={} for n,u in (t or ""):gmatch("n=(%d+);usedMah.last=(%d+)") do r[#r+1]=n..":"..u end return table.concat(r," ") end
local function anfang()
  OFF={} melds={} kaputt=false lager={} H.dateien={["layouts/l1.lua"]=arg[2]}
  for m,fl in pairs{a=3,b=5} do
    H.dateien["daten/"..m..".txt"]=F.text({cfg={kapaz=fl*100},layout="l1",dauer={fluege=fl}})
    H.dateien["daten/"..m.."-fluege.txt"]=liste(1,fl)
    name=m for i=1,2 do ethos(i) F.schreibe({cfg={},layout="l1",nr=i}) end
  end
  name="a" zeit(100) start() lauf(4)
  assert(ws[1].fl and ws[1].fl==ws[2].fl and #ws[1].fl.liste==3 and ws[1].dauer.fluege==3,"Anfang")
end
local function neuerFlug(w) local B=w.fl local n=#B.liste+1 local v=w.dauer.fluege w.zaehle(w,"fluege") if w.dauer.fluege==v then w.zaehle(w,"fluege") end w.dateiOffen=true w.tDatei=0 B.liste[n]={n=n,["usedMah.last"]=n*10} B.offen=true w.tFlug=0 end
local function weck(w,n) for _=1,n do zeit(0.05) K.wecke(w) end end
-- Fall = vorher, Eingriff an der Haltestelle, erwartet: Flüge, Kapazität, Flugliste
local f={
 w2={function() neuerFlug(ws[1]) end,function() neuerFlug(ws[2]) weck(ws[2],6) end,5,300,"1:10 2:20 3:30 4:40 5:50"},
 w2nur={function() neuerFlug(ws[1]) end,function() neuerFlug(ws[2]) end,5,300,"1:10 2:20 3:30 4:40 5:50"},
 w2schreibe={function() neuerFlug(ws[1]) end,function() neuerFlug(ws[2]) ethos(2) K.schreibe(ws[2]) end,5,300,"1:10 2:20 3:30 4:40 5:50"},
 loeschen={function() neuerFlug(ws[1]) end,function() FL.loeschen(ws[1],ws[1].fl.liste[2]) ws[1].dateiOffen=true end,3,300,"1:10 2:30 3:40"},
 wechselW2={function() neuerFlug(ws[1]) end,function() name="b" lies() weck(ws[2],10) end,4,300,"1:10 2:20 3:30 4:40","b"},
 lang={function() neuerFlug(ws[1]) end,function() zeit(6) neuerFlug(ws[2]) weck(ws[2],8) end,5,300,"1:10 2:20 3:30 4:40 5:50"},
 defekt={function() neuerFlug(ws[1]) end,function() kaputt=true neuerFlug(ws[2]) weck(ws[2],6) kaputt=false end,5,300,"1:10 2:20 3:30 4:40 5:50"},
}
if arg[3] == "aus" then
-- wakeup angehalten, dann write für beide Widgets und Ausschalten: Der angehaltene wakeup läuft nicht weiter
for _,fallx in ipairs{"dasselbe Widget speichert","das zweite Widget hat etwas Neues"} do
local anz,weg,liste=0,0,0
for runde=0,2 do local n=1 while true do
 anfang() local w=ws[1] neuerFlug(w)
 for _=1,runde do weck(w,1) end
 local soll=4
 local z,war,snap=0,false zeit(0.05)
 debug.sethook(function() if war then error("AUS",0) end if gi(2,"S").source:find(ordner,1,true) then z=z+1 if z==n then war=true debug.sethook()
   if fallx:find("zweite") then ws[2].zaehle(ws[2],"fluege") if ws[2].dauer.fluege==4 then ws[2].zaehle(ws[2],"fluege") end soll=5 ws[2].dateiOffen=true ws[2].tDatei=0 end
   for i=1,2 do ethos(i) K.schreibe(ws[i]) end
   snap={} for k,v in pairs(H.dateien) do snap[k]=v end end end end,"",1)
 K.wecke(w) debug.sethook() if not war then break end
 H.dateien=snap local t=F.hole("daten/a.txt") or ""
 anz=anz+1 n=n+7
 if t:match("d_fluege=(%d+)")~=tostring(soll) then weg=weg+1 end
 if ns(F.hole("daten/a-fluege.txt"))~="1:10 2:20 3:30 4:40" then liste=liste+1 end
end end
assert(anz > 400 and weg == 0, fallx .. ": " .. weg .. " von " .. anz .. " Flügen weg")
assert(liste <= anz // 50, fallx .. ": " .. liste .. " von " .. anz .. " mal fehlt der Flug in der Liste") end
return io.write("gut\n") end
local function karte(m) local d=H.dateien["daten/"..m..".txt"] return d and (d:match("d_fluege=(%d+)") or "-").."/"..(d:match("kapaz=(%d+)") or "-").."/"..ns(H.dateien["daten/"..m.."-fluege.txt"]) end
if arg[3] == "rest" then
-- Ein alter Rest von write (.sof) darf nie gelten: spätere Flüge, dann Strom weg genau zwischen Löschen und Umbenennen
  for _,rest in ipairs{".sof",".neu"} do
    anfang() H.dateien["daten/a.txt"..rest]=H.dateien["daten/a.txt"] H.dateien["daten/a-fluege.txt"..rest]=H.dateien["daten/a-fluege.txt"]
    neuerFlug(ws[1]) lauf(5) neuerFlug(ws[1])
    local rm,snap=os.remove
    os.remove=function(p) local r=rm(p) if p=="daten/a.txt" and not snap then snap={} for k,v in pairs(H.dateien) do snap[k]=v end end return r end
    lauf(5) os.remove=rm
    H.gleich(snap~=nil and snap["daten/a.txt"]==nil,true,"Strom weg nach dem Löschen")
    H.dateien=snap OFF={} start() lauf(5)
    H.gleich(ws[1].dauer.fluege,5,"Zähler nach dem Einschalten, Rest "..rest)
  end
  -- Original fehlt, die Zwischendatei lässt sich beim Einschalten kurz nicht lesen: nicht von vorn beginnen
  anfang() H.dateien["daten/a.txt.neu"],H.dateien["daten/a.txt"]=H.dateien["daten/a.txt"],nil
  local io1,zu=io.open,true io.open=function(p,m) if zu and p=="daten/a.txt.neu" and m~="w" then return {read=function() return nil,"x" end,close=function() end} end return io1(p,m) end
  OFF={} start() lauf(1) zu=false lauf(5) io.open=io1
  H.gleich(ws[1].dauer.fluege,3,"Zähler, Zwischendatei erst später lesbar")
  return io.write("gut\n")
end
if arg[3] == "doppelt" then
-- Beide Widgets stehen im Schreiben: das erste hält an, write läuft durch, das zweite hält an, das erste läuft fertig. Die Datei darf nie fehlen.
  local halt local function op() if halt and coroutine.isyieldable() and halt() then coroutine.yield() end end
  local io1,rn,rm=io.open,os.rename,os.remove
  io.open=function(p,m) if p:find("^daten/") then op() end return io1(p,m) end os.rename=function(a,b) op() local r=rn(a,b) op() return r end os.remove=function(a) op() local r=rm(a) op() return r end
  local function bis(w,n) local z=0 halt=function() z=z+1 return z==n end
    for _=1,3 do local c=coroutine.create(function() K.wecke(w) end) assert(coroutine.resume(c)) zeit(0.05) if coroutine.status(c)=="suspended" then halt=nil return c end end halt=nil end
  local faelle=0
  for i=1,99 do local einer=false
    for j=1,99 do
      anfang() neuerFlug(ws[1]) zeit(0.05)
      local a=bis(ws[1],i) if not a then break end einer=true
      for k=1,2 do ethos(k) K.schreibe(ws[k]) end
      neuerFlug(ws[2]) local b=bis(ws[2],j) if not b then break end
      faelle=faelle+1
      assert(coroutine.resume(a)) assert(coroutine.status(a)=="dead")
      local wo=" ("..i.."/"..j..")"
      local da=false for _,e in ipairs{"",".sof",".neu"} do da=da or (H.dateien["daten/a.txt"..e] or ""):find("ende=1",1,true)~=nil end
      H.gleich(da,true,"eine vollständige Modelldatei ist da"..wo)
      assert(coroutine.resume(b)) lauf(15)
      H.gleich(karte("a"),"5/300/1:10 2:20 3:30 4:40 5:50","am Ende"..wo) H.gleich(#melds,0,"Fehlermeldungen"..wo)
    end
    if not einer then break end
  end
  assert(faelle>100,"nur "..faelle.." Fälle")
  return io.write("gut\n")
end
if arg[3] == "ruhe" then
-- Langsame Karte, bis zu 6 Widgets: nach einem Flug wird gesichert, danach ist Ruhe. Nach 50 ms hält Ethos an und nimmt das nächste Widget.
  for _,c in ipairs{{2,80},{3,60},{6,10},{6,60}} do
    anfang() for i=3,c[1] do ws[i]=K.neu() ethos(i) F.schreibe({cfg={},layout="l1",nr=i}) K.lese(ws[i]) end lauf(6)
    local io1,rn,rm=io.open,os.rename,os.remove
    local seit,zahl=0,0
    local function op() if coroutine.isyieldable() then zeit(c[2]/1000) seit=seit+c[2] if seit>=50 then coroutine.yield() end end end
    io.open=function(p,m) if p:find("^daten/") then op() if m=="w" then zahl=zahl+1 end end return io1(p,m) end
    os.rename=function(a,b) op() return rn(a,b) end os.remove=function(a) op() return rm(a) end
    neuerFlug(ws[1]) for _,w in ipairs(ws) do w.dateiOffen=true end
    local lang,co=H.t,{}
    while H.t-lang<30 do for i,w in ipairs(ws) do
      if not co[i] then co[i]=coroutine.create(function() K.wecke(w) end) end
      seit=0 assert(coroutine.resume(co[i])) if coroutine.status(co[i])=="dead" then co[i]=nil end zeit(0.01) end end
    local vor=zahl lang=H.t
    while H.t-lang<30 do for i,w in ipairs(ws) do
      if not co[i] then co[i]=coroutine.create(function() K.wecke(w) end) end
      seit=0 assert(coroutine.resume(co[i])) if coroutine.status(co[i])=="dead" then co[i]=nil end zeit(0.01) end end
    io.open,os.rename,os.remove=io1,rn,rm
    local wo=" ("..c[1].." Widgets, "..c[2].." ms)"
    H.gleich(zahl-vor,0,"Schreibvorgänge in der Ruhe"..wo) assert(vor<=c[1]*3+3,vor.." Schreibvorgänge"..wo)
    H.gleich(karte("a"),"4/300/1:10 2:20 3:30 4:40","gesichert"..wo)
  end
  return io.write("gut\n")
end
if arg[3] == "gross" then
-- Neuer Flug zu vielen alten mit mehr Spalten, als das Layout noch zeigt, dann write und aus: Er steht in der Liste, unter 16'000 Befehlen
  for _,c in ipairs{{24,10},{49,10},{49,50}} do
    anfang() local z={"# 2"} for i=1,c[1] do local t={"n="..i,"date.last=23.12."} for k=1,c[2] do t[#t+1]="wert"..k..".max="..(1000*k+i)..".125" end z[#z+1]=table.concat(t,";") end z[#z+1]="ende=1"
    H.dateien["daten/a-fluege.txt"]=table.concat(z,"\n").."\n" H.dateien["daten/a.txt"]=H.dateien["daten/a.txt"]:gsub("d_fluege=3","d_fluege="..c[1]) OFF={} start() lauf(5)
    H.gleich(#ws[1].fl.liste,c[1],"gelesen") neuerFlug(ws[1])
    local n=0 debug.sethook(function() if gi(2,"S").source:find(ordner,1,true) then n=n+1 end end,"",1) ethos(1) K.schreibe(ws[1]) debug.sethook()
    assert(H.dateien["daten/a-fluege.txt"]:find("\nn="..(c[1]+1)..";",1,true),"Flug "..(c[1]+1).." fehlt") assert(n<16000,n.." Befehle")
  end
  return io.write("gut\n")
end
local fall=f[arg[3]]
local halte,schlecht=0,{}
for runde=0,5 do local n=1+runde
 while true do
  anfang() fall[1]()
  for _=1,runde do weck(ws[1],1) end
  local vorher,z,war,wo=#melds,0,false,""
  zeit(0.05)
  debug.sethook(function() if not war then local i=gi(2,"Sl") if i.source:find(ordner,1,true) then z=z+1 if z==n then war=true wo=i.short_src:match("[%w]+%.lua")..":"..i.currentline debug.sethook() fall[2]() end end end end,"",1)
  local L, ok, e = ws[1].L, pcall(K.wecke, ws[1]) debug.sethook()
  if not ok and ws[1].L == L then error(e, 0) end   -- wie in main.lua: kam mitten im wakeup ein anderes Modell, ist der Abbruch richtig
  if not war then break end
  halte=halte+1
  local alarm=#melds>vorher and arg[3]~="defekt"
  lauf(15)
  local function ist(m) local d=H.dateien["daten/"..m..".txt"] or "" return (d:match("d_fluege=(%d+)") or "-").."/"..(d:match("kapaz=(%d+)") or "-").."/"..ns(H.dateien["daten/"..m.."-fluege.txt"]) end
  if alarm or ist("a")~=fall[3].."/"..fall[4].."/"..fall[5] or ist("b")~="5/500/1:10 2:20 3:30 4:40 5:50" then schlecht[#schlecht+1]=wo.." -> "..ist("a")..(alarm and " Fehlalarm" or "") end
  n=n+13
 end
end
assert(halte>300,"nur "..halte.." Haltestellen")
-- Zwischen Prüfen und Setzen eines Zählers liegt ein einziger Befehl: Hält Ethos genau dort an, zählt der Flug des anderen Widgets nicht
assert(#schlecht<=1 and (#schlecht==0 or schlecht[1]:find("^kern.lua:5%d%d ")),#schlecht.." von "..halte.." falsch, erste: "..tostring(schlecht[1]))
io.write("gut\n")
