#include <vector>

struct Partition {
    int max_empty_size;
};

int worstFit(const std::vector<Partition>& partitions, int process_size) {
    int max_diff = -1;
    int index = -1;  

    for (int i = 0; i < partitions.size(); ++i) {
        int available = partitions[i].max_empty_size;
        if (available >= process_size && (available - process_size) > max_diff) {
            max_diff = available - process_size;
            index = static_cast<int>(i);
        }
    }

    return index;
}
