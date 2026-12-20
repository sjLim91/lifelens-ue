// Validation-only. Included after the pinned native test's declarations, not in product.

struct E21RuntimeStorePair {
    std::vector<std::uint8_t> active,ruined;
    CharacterId actor=0;
    FacilityId facility=0;
    StorageId storage=0;
    std::uint64_t token=0;
    std::uint64_t seed=0;
    int minute=-1;
};

static bool observeE21RuntimeStorePair(
    Simulation& approvedSetup,CharacterId actor,FacilityId facility,StorageId storage,
    int maxMinutes,E21RuntimeStorePair& out,std::string& error)
{
    using namespace lifelens;
    if(actor==0 || facility==0 || storage==0 || maxMinutes<1 || maxMinutes>240){
        error="invalid fixture scope";return false;
    }
    const auto findActor=[actor](const World& w){
        return std::find_if(w.characters.begin(),w.characters.end(),
            [actor](const Character& c){return c.id==actor&&c.alive;});
    };
    const auto findStore=[storage](const World& w){
        return std::find_if(w.storageSites.begin(),w.storageSites.end(),
            [storage](const StorageSite& s){return s.id==storage;});
    };
    const auto food=[](const Inventory& i){return i.count(ItemKind::RawMaterial,MaterialKind::PlantFood);};
    const auto getFacility=[facility](auto& w){
        return std::find_if(w.facilities.begin(),w.facilities.end(),
            [facility](const ConstructedFacility& f){return f.id==facility;});
    };

    for(int elapsed=0;elapsed<=maxMinutes;++elapsed){
        const auto pre=approvedSetup.captureSnapshot();
        const auto f=getFacility(pre.world);
        const auto a=findActor(pre.world);
        const auto s=findStore(pre.world);
        const auto it=pre.runtime.find(actor);
        if(f==pre.world.facilities.end() || a==pre.world.characters.end()
           || s==pre.world.storageSites.end() || it==pre.runtime.end()
           || f->linkedStorage!=storage || !facilityOperationalAndActive(*f)){
            error="approved warehouse or actor no longer available";return false;
        }
        const auto& p=it->second.pendingContext;
        if(pre.world.generationVersion==4 && p.active() && p.kind==ContextActionKind::Civilization
           && p.civilization.intent==CivilizationIntent::Store && p.civilization.storage==storage
           && p.civilization.item==ItemKind::RawMaterial && p.civilization.material==MaterialKind::PlantFood
           && p.civilization.quantity==1 && p.hasSpatialTarget
           && p.targetPos.x==s->pos.x && p.targetPos.y==s->pos.y
           && food(a->civilization.inventory)==3 && food(s->inventory)==1){
            Simulation check(pre.world.seed,pre.world.populationSeed,pre.world.generationVersion,pre.ruleset);
            if(!check.restoreSnapshot(pre,&error)) return false;
            const std::string suffix=" core_step_token="+std::to_string(p.token);
            const auto hasReceipt=[&](const std::string& line){
                return line.find(" -> Civilization Store ")!=std::string::npos
                    &&line.size()>=suffix.size()
                    &&line.compare(line.size()-suffix.size(),suffix.size(),suffix)==0;
            };
            if(std::any_of(check.logs().begin(),check.logs().end(),hasReceipt)){
                error="Store token already had a completion record";return false;
            }
            check.step();
            const auto post=check.captureSnapshot();
            const auto paidBy=findActor(post.world);
            const auto paidTo=findStore(post.world);
            const auto paidRuntime=post.runtime.find(actor);
            if(post.world.minute==pre.world.minute+1 && paidBy!=post.world.characters.end()
               &&paidTo!=post.world.storageSites.end() &&paidRuntime!=post.runtime.end()
               &&paidRuntime->second.pendingContext.token!=p.token
               &&food(paidBy->civilization.inventory)==2 &&food(paidTo->inventory)==2
               &&std::count_if(check.logs().begin(),check.logs().end(),hasReceipt)==1){
                auto ruined=pre;
                const auto ru=getFacility(ruined.world);
                if(ru->buildingGrade!=0 || !applyFacilityWear(*ru,ru->durability)
                   ||ru->state!=FacilityState::Ruined ||ru->active ||ru->linkedStorage!=storage){
                    error="controlled wear did not produce a linked ruin";return false;
                }
                E21RuntimeStorePair pair;
                if(!encodeSimulationSnapshot(pre,pair.active,&error)
                   ||!encodeSimulationSnapshot(ruined,pair.ruined,&error)
                   ||pair.active.empty() ||pair.ruined.empty() ||pair.active==pair.ruined){
                    error="canonical pair encoding rejected: "+error;return false;
                }
                // Restoring the one changed facility must restore all input bytes.
                const auto ruinedFacility=*ru;
                *ru=*f;
                std::vector<std::uint8_t> reverted;
                if(!encodeSimulationSnapshot(ruined,reverted,&error) ||reverted!=pair.active){
                    error="fixture pair differs outside controlled facility wear";return false;
                }
                *ru=ruinedFacility;
                const auto exactRoundTrip=[&](const std::vector<std::uint8_t>& bytes){
                    SimulationStateSnapshot decoded;
                    if(!decodeSimulationSnapshot(bytes,decoded,&error))return false;
                    Simulation roundTrip(decoded.world.seed,decoded.world.populationSeed,
                                         decoded.world.generationVersion,decoded.ruleset);
                    if(!roundTrip.restoreSnapshot(decoded,&error))return false;
                    std::vector<std::uint8_t> saved;
                    return encodeSimulationSnapshot(roundTrip.captureSnapshot(),saved,&error)&&saved==bytes;
                };
                if(!exactRoundTrip(pair.active)||!exactRoundTrip(pair.ruined)){
                    error="fixture bytes failed same-toolchain exact restore: "+error;return false;
                }
                pair.actor=actor;
                pair.facility=facility;
                pair.storage=storage;
                pair.token=p.token;
                pair.seed=pre.world.seed;
                pair.minute=pre.world.minute;
                out=std::move(pair);
                return true;
            }
        }
        if(elapsed<maxMinutes) approvedSetup.step();
    }
    error="no actual issued PlantFood Store x1 with next-minute paid receipt within scope";
    return false;
}

static int verifyE21NativeStore(Simulation& simulation, CharacterId actor,
                                FacilityId facility, StorageId storage)
{
    E21RuntimeStorePair pair;
    std::string why;
    if(!observeE21RuntimeStorePair(simulation,actor,facility,storage,240,pair,why)){
        std::cout<<"E21_NATIVE_STOP no_verified_issued_pair\n";
        return 13;
    }
    for(bool collapsed:{false,true}){
        const auto& bytes=collapsed?pair.ruined:pair.active;
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(bytes,decoded,&why));
        Simulation arm(decoded.world.seed,decoded.world.populationSeed,
                       decoded.world.generationVersion,decoded.ruleset);
        CHECK(arm.restoreSnapshot(decoded,&why));
        const auto locateActor=[&](const World& w){
            return std::find_if(w.characters.begin(),w.characters.end(),
                [&](const Character& c){return c.id==pair.actor&&c.alive;});
        };
        const auto locateStock=[&](const World& w){
            return std::find_if(w.storageSites.begin(),w.storageSites.end(),
                [&](const StorageSite& s){return s.id==pair.storage;});
        };
        const auto total=[](const Inventory& i){
            return i.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
        };
        const auto before=arm.captureSnapshot();
        const auto from=locateActor(before.world);
        const auto to=locateStock(before.world);
        const auto oldRuntime=before.runtime.find(pair.actor);
        CHECK(from!=before.world.characters.end() && to!=before.world.storageSites.end());
        CHECK(oldRuntime!=before.runtime.end() && oldRuntime->second.pendingContext.token==pair.token);
        CHECK(total(from->civilization.inventory)==3 && total(to->inventory)==1);
        arm.step();
        const auto after=arm.captureSnapshot();
        const auto owner=locateActor(after.world);
        const auto stock=locateStock(after.world);
        const auto runtime=after.runtime.find(pair.actor);
        CHECK(after.world.minute==pair.minute+1);
        CHECK(owner!=after.world.characters.end() && stock!=after.world.storageSites.end());
        CHECK(runtime!=after.runtime.end() && runtime->second.pendingContext.token!=pair.token);
        const int held=total(owner->civilization.inventory);
        const int banked=total(stock->inventory);
        CHECK(held==(collapsed?3:2) && banked==(collapsed?1:2));
        const std::string tokenSuffix=" core_step_token="+std::to_string(pair.token);
        const auto paid=std::count_if(arm.logs().begin(),arm.logs().end(),[&](const std::string& line){
            return line.find(" -> Civilization Store ")!=std::string::npos
                && line.size()>=tokenSuffix.size()
                && line.compare(line.size()-tokenSuffix.size(),tokenSuffix.size(),tokenSuffix)==0;
        });
        CHECK(paid==(collapsed?0:1));
        std::cout<<"E21_NATIVE_ARM "<<(collapsed?"ruined":"operational")
                 <<" actor="<<pair.actor<<" token="<<pair.token<<" minute="<<pair.minute
                 <<" held=3->"<<held<<" banked=1->"<<banked<<" completion_count="<<paid<<"\n";
    }
    return 0;
}
