#pragma once

#include <algorithm>
#include <cstddef>
#include <queue>
#include <unordered_map>
#include <unordered_set>
#include <vector>

#include "Ids.h"

namespace lifelens {

enum class KinshipType {
    Unrelated,
    Self,
    Parent,
    Child,
    Sibling,
    HalfSibling,
    Spouse,
    Grandparent,
    Grandchild,
    InLaw
};

inline bool isRomanceProhibitedKinship(KinshipType type)
{
    switch(type){
        case KinshipType::Self:
        case KinshipType::Parent:
        case KinshipType::Child:
        case KinshipType::Sibling:
        case KinshipType::HalfSibling:
        case KinshipType::Grandparent:
        case KinshipType::Grandchild:
            return true;
        case KinshipType::Unrelated:
        case KinshipType::Spouse:
        case KinshipType::InLaw:
            return false;
    }
    return true;
}

struct GenealogyNode {
    CharacterId characterId=0;
    std::vector<CharacterId> parents;
    std::vector<CharacterId> children;
    std::vector<CharacterId> spouses;
};

inline bool genealogyContains(const std::vector<CharacterId>& ids,CharacterId id)
{
    return std::find(ids.begin(),ids.end(),id)!=ids.end();
}

inline void genealogyAddUnique(std::vector<CharacterId>& ids,CharacterId id)
{
    if(id!=0 && !genealogyContains(ids,id)) ids.push_back(id);
}

class GenealogyBook {
public:
    // One read-only phase only: no mutation of the book or public Node IDs
    // while this view is alive. A new phase builds a fresh first-ID index.
    class ReadView {
        friend class GenealogyBook;
        const std::vector<GenealogyNode>& nodes_;
        std::unordered_map<CharacterId,std::size_t> index_;

        explicit ReadView(const std::vector<GenealogyNode>& nodes):nodes_(nodes)
        {
            index_.reserve(nodes_.size());
            for(std::size_t i=0;i<nodes_.size();++i){
                index_.emplace(nodes_[i].characterId,i);
            }
        }
    public:
        const GenealogyNode* find(CharacterId id) const
        {
            const auto entry=index_.find(id);
            return entry==index_.end() ? nullptr : &nodes_[entry->second];
        }
        KinshipType relationBetween(CharacterId from,CharacterId to) const
        {
            return GenealogyBook::relationBetweenUsing(*this,from,to);
        }
    };

    ReadView readView() const & { return ReadView(nodes_); }
    ReadView readView() const && = delete;
    GenealogyNode& getOrCreate(CharacterId id)
    {
        for(auto& node:nodes_) if(node.characterId==id) return node;
        nodes_.push_back(GenealogyNode{});
        nodes_.back().characterId=id;
        return nodes_.back();
    }

    const GenealogyNode* find(CharacterId id) const
    {
        for(const auto& node:nodes_) if(node.characterId==id) return &node;
        return nullptr;
    }

    bool canRegisterBirth(CharacterId child,CharacterId parentA,CharacterId parentB) const
    {
        if(child==0 || parentA==0 || parentB==0 || child==parentA || child==parentB || parentA==parentB) return false;
        const GenealogyNode* existing=find(child);
        if(existing==nullptr || existing->parents.empty()) return true;
        return existing->parents.size()==2 &&
               genealogyContains(existing->parents,parentA) &&
               genealogyContains(existing->parents,parentB);
    }

    bool registerBirth(CharacterId child,CharacterId parentA,CharacterId parentB)
    {
        if(!canRegisterBirth(child,parentA,parentB)) return false;

        // Ensure every node exists first. Creating a later node can reallocate the
        // vector, so references/pointers are acquired only after all growth is done.
        getOrCreate(child);
        getOrCreate(parentA);
        getOrCreate(parentB);

        GenealogyNode* childNode=findMutable(child);
        GenealogyNode* a=findMutable(parentA);
        GenealogyNode* b=findMutable(parentB);
        if(childNode==nullptr || a==nullptr || b==nullptr) return false;

        genealogyAddUnique(childNode->parents,parentA);
        genealogyAddUnique(childNode->parents,parentB);
        genealogyAddUnique(a->children,child);
        genealogyAddUnique(b->children,child);
        return true;
    }

    bool linkSpouses(CharacterId a,CharacterId b)
    {
        if(a==0 || b==0 || a==b) return false;

        getOrCreate(a);
        getOrCreate(b);
        GenealogyNode* first=findMutable(a);
        GenealogyNode* second=findMutable(b);
        if(first==nullptr || second==nullptr) return false;

        genealogyAddUnique(first->spouses,b);
        genealogyAddUnique(second->spouses,a);
        return true;
    }

    bool unlinkSpouses(CharacterId a,CharacterId b)
    {
        GenealogyNode* first=findMutable(a);
        GenealogyNode* second=findMutable(b);
        if(first==nullptr || second==nullptr) return false;
        const auto eraseId=[](std::vector<CharacterId>& ids,CharacterId id){
            const auto old=ids.size();
            ids.erase(std::remove(ids.begin(),ids.end(),id),ids.end());
            return ids.size()!=old;
        };
        const bool one=eraseId(first->spouses,b);
        const bool two=eraseId(second->spouses,a);
        return one || two;
    }

    std::size_t sharedParentCount(CharacterId a,CharacterId b) const
    {
        return countSharedParents(*this,a,b);
    }

    bool isDirectParent(CharacterId parent,CharacterId child) const
    {
        return hasDirectParent(*this,parent,child);
    }

    bool isSiblingLike(CharacterId a,CharacterId b) const
    {
        return siblingLike(*this,a,b);
    }

    KinshipType relationBetween(CharacterId from,CharacterId to) const
    {
        return relationBetweenUsing(*this,from,to);
    }

    std::vector<CharacterId> ancestors(CharacterId id,int maxDepth=8) const
    {
        return traverse(id,maxDepth,true);
    }

    std::vector<CharacterId> descendants(CharacterId id,int maxDepth=8) const
    {
        return traverse(id,maxDepth,false);
    }

    const std::vector<GenealogyNode>& all() const { return nodes_; }

private:
    GenealogyNode* findMutable(CharacterId id)
    {
        for(auto& node:nodes_) if(node.characterId==id) return &node;
        return nullptr;
    }

    template <class Lookup>
    static std::size_t countSharedParents(const Lookup& lookup,CharacterId a,CharacterId b)
    {
        const GenealogyNode* first=lookup.find(a);
        const GenealogyNode* second=lookup.find(b);
        if(first==nullptr || second==nullptr) return 0;
        std::size_t count=0;
        for(CharacterId parent:first->parents){
            if(genealogyContains(second->parents,parent)) ++count;
        }
        return count;
    }

    template <class Lookup>
    static bool hasDirectParent(const Lookup& lookup,CharacterId parent,CharacterId child)
    {
        const GenealogyNode* childNode=lookup.find(child);
        return childNode!=nullptr && genealogyContains(childNode->parents,parent);
    }

    template <class Lookup>
    static bool siblingLike(const Lookup& lookup,CharacterId a,CharacterId b)
    {
        return a!=b && countSharedParents(lookup,a,b)>0;
    }

    template <class Lookup>
    static KinshipType relationBetweenUsing(const Lookup& lookup,CharacterId from,CharacterId to)
    {
        if(from==0 || to==0) return KinshipType::Unrelated;
        if(from==to) return KinshipType::Self;
        if(hasDirectParent(lookup,from,to)) return KinshipType::Parent;
        if(hasDirectParent(lookup,to,from)) return KinshipType::Child;

        const GenealogyNode* fromNode=lookup.find(from);
        const GenealogyNode* toNode=lookup.find(to);
        if(fromNode!=nullptr && genealogyContains(fromNode->spouses,to)) return KinshipType::Spouse;

        const std::size_t shared=countSharedParents(lookup,from,to);
        if(shared>=2) return KinshipType::Sibling;
        if(shared==1) return KinshipType::HalfSibling;

        if(toNode!=nullptr){
            for(CharacterId parent:toNode->parents){
                if(hasDirectParent(lookup,from,parent)) return KinshipType::Grandparent;
            }
        }
        if(fromNode!=nullptr){
            for(CharacterId parent:fromNode->parents){
                if(hasDirectParent(lookup,to,parent)) return KinshipType::Grandchild;
            }
        }

        if(inLawUsing(lookup,from,to)) return KinshipType::InLaw;
        return KinshipType::Unrelated;
    }

    template <class Lookup>
    static bool inLawUsing(const Lookup& lookup,CharacterId a,CharacterId b)
    {
        const GenealogyNode* first=lookup.find(a);
        const GenealogyNode* second=lookup.find(b);
        if(first==nullptr || second==nullptr) return false;

        for(CharacterId spouse:first->spouses){
            if(hasDirectParent(lookup,spouse,b) || hasDirectParent(lookup,b,spouse) || siblingLike(lookup,spouse,b)) return true;
        }
        for(CharacterId spouse:second->spouses){
            if(hasDirectParent(lookup,spouse,a) || hasDirectParent(lookup,a,spouse) || siblingLike(lookup,spouse,a)) return true;
        }
        return false;
    }

    std::vector<CharacterId> traverse(CharacterId id,int maxDepth,bool upward) const
    {
        std::vector<CharacterId> result;
        if(id==0 || maxDepth<=0) return result;
        std::queue<std::pair<CharacterId,int>> pending;
        std::unordered_set<CharacterId> seen;
        pending.push({id,0});
        seen.insert(id);
        while(!pending.empty()){
            const auto current=pending.front();
            pending.pop();
            if(current.second>=maxDepth) continue;
            const GenealogyNode* node=find(current.first);
            if(node==nullptr) continue;
            const auto& next=upward ? node->parents : node->children;
            for(CharacterId relative:next){
                if(seen.insert(relative).second){
                    result.push_back(relative);
                    pending.push({relative,current.second+1});
                }
            }
        }
        return result;
    }

    std::vector<GenealogyNode> nodes_;
};

} // namespace lifelens
