from pathlib import Path
import hashlib
source=Path('Source/LifeLensCore/include/lifelens/InitialPopulation.h')
text=source.read_text()
out=Path('proof');out.mkdir(exist_ok=True)
print('SOURCE',hashlib.sha256(text.encode()).hexdigest())
pairs=[
 ('std::shuffle(maleNames.begin(),maleNames.end(),rng);','male-name-shuffle','0'),
 ('std::shuffle(femaleNames.begin(),femaleNames.end(),rng);','female-name-shuffle','0'),
 ('founder.personality=Personality::generate(rng);','personality','id'),
 ('founder.genetics=generateFounderGenetics(rng);','traits','id'),
 ('founder.needs={need(),need(),need(),need(),need()};','needs','id'),
 ('founder.sleepTendency=founder.baseSleepTendency;','body-rate','id'),
 ('founder.birthMinute=currentMinute-(age*LifeMinutesPerYear)-birthdayOffset(rng);','age','id')]
for a,label,id in pairs:
 assert text.count(a)==1
 text=text.replace(a,a+f' ::record_rng("{label}",{id},rng);')
(out/'FounderMeasured.h').write_text(text)
